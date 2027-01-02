import axios from 'axios';
import { parse } from 'csv-parse/sync';
import mongoose from 'mongoose';
import { pino } from 'pino';
import { getRates, convertWithRates, type ExchangeRates } from '../../services/currency.service.js';
import { AccountModel } from '../accounts/account.model.js';
import { HoldingModel, type IHolding, type AssetType } from './holding.model.js';
import * as holdingRepository from './holding.repository.js';
import type { CreateHoldingDTO, UpdateHoldingDTO } from './holding.repository.js';
import { HoldingIncomeModel, type IHoldingIncome, type IncomeType } from './holdingIncome.model.js';
import { getLatestQuotes, searchCrypto } from './integrations/coinmarketcap.client.js';
import { getQuote, searchSymbol } from './integrations/finnhub.client.js';
import { InvestmentOperationModel } from './investmentOperation.model.js';

const logger = pino({ name: 'holding.service' });

// ---------------------------------------------------------------------------
// Return types
// ---------------------------------------------------------------------------

export interface HoldingWithValue extends IHolding {
  currentValue: number;
  totalCost: number;
  pnl: number;
  pnlPercentage: number;
  portfolioPercentage: number;
}

export interface TickerSearchResult {
  symbol: string;
  name: string;
  type: string;
  exchange?: string | undefined;
}

export interface ImportResult {
  created: number;
  updated: number;
  errors: string[];
}

export interface PortfolioSummary {
  totalValue: number;
  totalCost: number;
  totalPnl: number;
  totalPnlPercentage: number;
  totalDividendsYtd: number;
  byAssetType: Array<{ type: string; value: number; percentage: number }>;
  topHoldings: HoldingWithValue[];
}

export interface AddIncomeDTO {
  type: IncomeType;
  amount: number;
  currency: string;
  date: Date;
  notes?: string;
}

/** Typed by the user or taken from a broker statement */
type IncomeRecord = Pick<IHoldingIncome, '_id' | 'amount' | 'currency' | 'date'> & {
  type: string;
  notes?: string;
};

export interface IncomeHistory {
  records: IncomeRecord[];
  totalYtd: number;
}

// ---------------------------------------------------------------------------
// Error class
// ---------------------------------------------------------------------------

export class HoldingError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly statusCode: number = 400,
  ) {
    super(message);
    this.name = 'HoldingError';
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Converts a quantity string to a float number for arithmetic. */
function quantityToNumber(quantity: string): number {
  const n = parseFloat(quantity);
  return isNaN(n) ? 0 : n;
}

/** Enriches a holding document with computed financial fields. */
function enrichHolding(holding: IHolding, portfolioTotalValue: number): HoldingWithValue {
  const qty = quantityToNumber(holding.quantity);
  const currentPrice = holding.currentPrice ?? 0;
  const avgBuy = holding.averageBuyPrice;

  const currentValue = qty * currentPrice;
  const totalCost = qty * avgBuy;
  const pnl = currentValue - totalCost;
  const pnlPercentage = totalCost > 0 ? (pnl / totalCost) * 100 : 0;
  const portfolioPercentage =
    portfolioTotalValue > 0 ? (currentValue / portfolioTotalValue) * 100 : 0;

  // Cast to HoldingWithValue by adding computed fields
  const enriched = holding as HoldingWithValue;
  enriched.currentValue = Math.round(currentValue);
  enriched.totalCost = Math.round(totalCost);
  enriched.pnl = Math.round(pnl);
  enriched.pnlPercentage = Math.round(pnlPercentage * 100) / 100;
  enriched.portfolioPercentage = Math.round(portfolioPercentage * 100) / 100;

  return enriched;
}

/** Validates that an accountId belongs to the given userId. */
async function validateAccountOwnership(userId: string, accountId: string): Promise<void> {
  const account = await AccountModel.findOne({
    _id: new mongoose.Types.ObjectId(accountId),
    userId: new mongoose.Types.ObjectId(userId),
    isActive: true,
  })
    .select('_id')
    .lean()
    .exec();

  if (account === null) {
    throw new HoldingError(
      'ACCOUNT_NOT_FOUND',
      'Account not found or does not belong to this user',
      404,
    );
  }
}

/** Fetches crypto price and returns both price (in cents) and source currency. */
async function fetchCryptoPriceWithCurrency(
  symbol: string,
): Promise<{ price: number; currency: string } | undefined> {
  const normalised = symbol.toUpperCase();
  try {
    const quotes = await getLatestQuotes([normalised]);
    const quote = quotes[normalised];
    if (quote !== undefined) {
      return { price: Math.round(quote.price * 100), currency: 'USD' };
    }

    const searchRes = await axios.get<{
      coins: Array<{ id: string; symbol: string }>;
    }>('https://api.coingecko.com/api/v3/search', {
      params: { query: normalised },
    });

    const coin = searchRes.data.coins.find((c) => c.symbol.toUpperCase() === normalised);
    if (!coin) return undefined;

    const priceRes = await axios.get<{
      [key: string]: { eur: number; usd: number };
    }>('https://api.coingecko.com/api/v3/simple/price', {
      params: { ids: coin.id, vs_currencies: 'eur' },
    });

    const eurPrice = priceRes.data[coin.id]?.eur;
    if (eurPrice !== undefined) {
      return { price: Math.round(eurPrice * 100), currency: 'EUR' };
    }
    return undefined;
  } catch (err) {
    logger.warn({ err, symbol }, '[HoldingService] Failed to fetch crypto price from any source');
    return undefined;
  }
}

/** Fetches the current price (in cents) for a stock/ETF/bond symbol via Finnhub. */
async function fetchStockPrice(symbol: string): Promise<number | undefined> {
  try {
    const quote = await getQuote(symbol);
    if (quote === null) return undefined;
    // Finnhub returns price in the native currency — convert to cents
    return Math.round(quote.c * 100);
  } catch (err) {
    logger.warn({ err, symbol }, '[HoldingService] Failed to fetch stock price from Finnhub');
    return undefined;
  }
}

// ---------------------------------------------------------------------------
// CSV format detection and parsing
// ---------------------------------------------------------------------------

type CsvFormat = 'degiro' | 'etoro' | 'generic';

interface ParsedCsvRow {
  symbol: string;
  quantity: number;
  averageBuyPrice: number; // already in cents
  currency: string;
  exchange?: string | undefined;
}

function detectFormat(headers: string[]): CsvFormat {
  const lower = headers.map((h) => h.toLowerCase().trim());

  const hasDegiro =
    lower.some((h) => h === 'producto' || h === 'product') &&
    (lower.some((h) => h.includes('símbolo') || h.includes('simbolo') || h === 'symbol/isin') ||
      lower.some((h) => h === 'bolsa' || h === 'exchange'));

  if (hasDegiro) return 'degiro';

  const hasEtoro =
    lower.some((h) => h === 'ticker') && lower.some((h) => h === 'unidades' || h === 'units');

  if (hasEtoro) return 'etoro';

  return 'generic';
}

function parseRows(
  records: Record<string, string>[],
  format: CsvFormat,
): { rows: ParsedCsvRow[]; errors: string[] } {
  const rows: ParsedCsvRow[] = [];
  const errors: string[] = [];

  records.forEach((record, index) => {
    const rowNum = index + 2; // 1-based + header row
    try {
      let symbol: string;
      let quantity: number;
      let priceRaw: number;
      let currency: string;
      let exchange: string | undefined;

      // Normalize keys
      const row: Record<string, string> = {};
      for (const [k, v] of Object.entries(record)) {
        row[k.toLowerCase().trim()] = (v ?? '').trim();
      }

      if (format === 'degiro') {
        // DeGiro columns (ES locale)
        const rawSymbol =
          row['símbolo/isin'] ??
          row['simbolo/isin'] ??
          row['symbol/isin'] ??
          row['símbolo'] ??
          row['simbolo'] ??
          row['symbol'] ??
          '';
        const splitSymbol = rawSymbol.split('/');
        symbol = (splitSymbol[0] ?? '').trim().toUpperCase();
        quantity = parseFloat((row['cantidad'] ?? row['quantity'] ?? '').replace(',', '.'));
        priceRaw = parseFloat(
          (row['precio de cierre'] ?? row['close price'] ?? row['precio'] ?? '0').replace(',', '.'),
        );
        currency = (row['divisa'] ?? row['currency'] ?? 'EUR').toUpperCase();
        exchange = row['bolsa'] ?? row['exchange'];
      } else if (format === 'etoro') {
        symbol = (row['ticker'] ?? '').toUpperCase();
        quantity = parseFloat((row['unidades'] ?? row['units'] ?? '0').replace(',', '.'));
        priceRaw = parseFloat(
          (row['precio de compra'] ?? row['purchase price'] ?? row['precio'] ?? '0').replace(
            ',',
            '.',
          ),
        );
        currency = (row['divisa'] ?? row['currency'] ?? 'USD').toUpperCase();
      } else {
        // Generic format
        symbol = (row['symbol'] ?? row['ticker'] ?? '').toUpperCase();
        quantity = parseFloat((row['quantity'] ?? row['qty'] ?? '0').replace(',', '.'));
        priceRaw = parseFloat(
          (row['averagebuyprice'] ?? row['average_buy_price'] ?? row['price'] ?? '0').replace(
            ',',
            '.',
          ),
        );
        currency = (row['currency'] ?? 'USD').toUpperCase();
        exchange = row['exchange'];
      }

      if (!symbol) {
        errors.push(`Row ${rowNum}: missing symbol`);
        return;
      }
      if (isNaN(quantity) || quantity <= 0) {
        errors.push(`Row ${rowNum} (${symbol}): invalid quantity`);
        return;
      }
      if (isNaN(priceRaw) || priceRaw < 0) {
        errors.push(`Row ${rowNum} (${symbol}): invalid price`);
        return;
      }

      rows.push({
        symbol,
        quantity,
        averageBuyPrice: Math.round(priceRaw * 100), // convert to cents
        currency,
        exchange: exchange && exchange.trim() !== '' ? exchange.trim() : undefined,
      });
    } catch (err) {
      errors.push(`Row ${rowNum}: ${String(err)}`);
    }
  });

  return { rows, errors };
}

// ---------------------------------------------------------------------------
// Service functions
// ---------------------------------------------------------------------------

export async function getUserHoldings(userId: string): Promise<HoldingWithValue[]> {
  const holdings = await holdingRepository.findByUser(userId);

  // Compute portfolio total value for percentage calculation
  const totalValue = holdings.reduce((sum, h) => {
    const qty = quantityToNumber(h.quantity);
    const price = h.currentPrice ?? 0;
    return sum + qty * price;
  }, 0);

  return holdings.map((h) => enrichHolding(h, totalValue));
}

export async function createHolding(userId: string, dto: CreateHoldingDTO): Promise<IHolding> {
  // Validate account ownership
  await validateAccountOwnership(userId, dto.accountId);

  let currentPrice: number | undefined;
  let priceUpdatedAt: Date | undefined;
  let priceSourceCurrency = 'USD'; // Default

  if (dto.assetType === 'crypto') {
    const priceWithCurrency = await fetchCryptoPriceWithCurrency(dto.symbol);
    if (priceWithCurrency !== undefined) {
      currentPrice = priceWithCurrency.price;
      priceSourceCurrency = priceWithCurrency.currency;
      priceUpdatedAt = new Date();
    }
  } else {
    // Stocks: Finnhub returns in native market currency (mostly USD)
    currentPrice = await fetchStockPrice(dto.symbol);
    priceSourceCurrency = 'USD';
    if (currentPrice !== undefined) priceUpdatedAt = new Date();
  }

  // Convert price from source currency to holding currency if needed
  let priceInHoldingCurrency = currentPrice;
  if (
    currentPrice !== undefined &&
    priceSourceCurrency.toUpperCase() !== dto.currency.toUpperCase()
  ) {
    try {
      const rates = await getRates(priceSourceCurrency.toUpperCase());
      priceInHoldingCurrency = convertWithRates(
        currentPrice,
        priceSourceCurrency,
        dto.currency,
        rates,
      );
    } catch (err) {
      logger.warn(
        { err, from: priceSourceCurrency, to: dto.currency, symbol: dto.symbol },
        'Failed to convert price to holding currency; using unconverted price',
      );
      // Fallback: use unconverted price (not ideal but better than failing)
    }
  }

  const holding = await holdingRepository.create({
    ...dto,
    userId,
    currentPrice: priceInHoldingCurrency ?? dto.currentPrice,
    priceUpdatedAt: priceUpdatedAt ?? dto.priceUpdatedAt,
    source: dto.source ?? 'manual',
  });

  // Invalidate dashboard cache
  import('../dashboard/dashboard.service.js')
    .then((m) => m.invalidateNetWorthCache(userId))
    .catch(() => {});

  return holding;
}

export async function updateHolding(
  userId: string,
  holdingId: string,
  dto: UpdateHoldingDTO,
): Promise<IHolding> {
  const existing = await holdingRepository.findById(holdingId, userId);
  if (existing === null) {
    throw new HoldingError('HOLDING_NOT_FOUND', 'Holding not found', 404);
  }

  // If accountId is changing, validate new account ownership
  if (dto.accountId !== undefined && dto.accountId !== existing.accountId.toHexString()) {
    if (existing.isin) {
      // Its movements would stay behind in the old account
      throw new HoldingError('IMPORTED_HOLDING', 'Imported holdings cannot change account', 409);
    }
    await validateAccountOwnership(userId, dto.accountId);
  }

  // The form sends the price in whole cents even when nobody touched it
  const isNewPrice =
    dto.currentPrice !== undefined && dto.currentPrice !== Math.round(existing.currentPrice ?? 0);
  const updated = await holdingRepository.update(holdingId, userId, {
    ...dto,
    ...(!isNewPrice && { currentPrice: undefined }),
    ...(isNewPrice && { priceUpdatedAt: new Date() }),
  });
  if (updated === null) {
    throw new HoldingError('HOLDING_NOT_FOUND', 'Holding not found', 404);
  }

  // Invalidate dashboard cache
  import('../dashboard/dashboard.service.js')
    .then((m) => m.invalidateNetWorthCache(userId))
    .catch(() => {});

  return updated;
}

export async function deleteHolding(userId: string, holdingId: string): Promise<void> {
  const holding = await holdingRepository.findById(holdingId, userId);
  if (holding === null) {
    throw new HoldingError('HOLDING_NOT_FOUND', 'Holding not found', 404);
  }
  if (holding.isin) {
    // Otherwise it would still count in the returns, and importing again would skip it
    await InvestmentOperationModel.deleteMany({
      userId: holding.userId,
      accountId: holding.accountId,
      isin: holding.isin,
    });
  }
  await holdingRepository.deleteHolding(holdingId, userId);

  // Invalidate dashboard cache
  import('../dashboard/dashboard.service.js')
    .then((m) => m.invalidateNetWorthCache(userId))
    .catch(() => {});
}

export async function searchTicker(
  query: string,
  type: 'crypto' | 'stock',
): Promise<TickerSearchResult[]> {
  if (type === 'crypto') {
    const results = await searchCrypto(query);
    return results.map((r) => ({
      symbol: r.symbol,
      name: r.name,
      type: 'crypto',
    }));
  }

  const results = await searchSymbol(query);
  return results.map((r) => ({
    symbol: r.symbol,
    name: r.description,
    type: r.type.toLowerCase(),
    exchange: r.displaySymbol.includes(':') ? r.displaySymbol.split(':')[0] : undefined,
  }));
}

export async function importFromCsv(
  userId: string,
  accountId: string,
  csvContent: string,
): Promise<ImportResult> {
  await validateAccountOwnership(userId, accountId);

  let records: Record<string, string>[];
  try {
    records = parse(csvContent, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
      relax_column_count: true,
    }) as Record<string, string>[];
  } catch (err) {
    return { created: 0, updated: 0, errors: [`CSV parse error: ${String(err)}`] };
  }

  if (!records || records.length === 0) {
    return { created: 0, updated: 0, errors: ['CSV file is empty or has no data rows'] };
  }

  const headers = Object.keys(records[0] ?? {});
  const format = detectFormat(headers);
  logger.info({ format, rowCount: records.length }, '[Holdings] CSV import detected format');

  const { rows, errors } = parseRows(records, format);

  let created = 0;
  let updated = 0;

  for (const row of rows) {
    try {
      const existing = await holdingRepository.findBySymbol(userId, row.symbol);

      if (existing !== null) {
        // Weighted-average for averageBuyPrice
        const existingQty = quantityToNumber(existing.quantity);
        const newQty = row.quantity;
        const totalQty = existingQty + newQty;
        const weightedAvgPrice =
          (existingQty * existing.averageBuyPrice + newQty * row.averageBuyPrice) / totalQty;

        await holdingRepository.update(existing._id.toHexString(), userId, {
          quantity: String(totalQty),
          averageBuyPrice: Math.round(weightedAvgPrice),
          currency: row.currency,
          exchange: row.exchange,
          source: 'csv_import',
        });
        updated++;
      } else {
        // Infer assetType from symbol characteristics (best-effort heuristic)
        const assetType = inferAssetType(row.symbol);

        await holdingRepository.create({
          userId,
          accountId,
          assetType,
          symbol: row.symbol,
          exchange: row.exchange,
          quantity: String(row.quantity),
          averageBuyPrice: row.averageBuyPrice,
          currency: row.currency,
          source: 'csv_import',
        });
        created++;
      }
    } catch (err) {
      errors.push(`Failed to upsert ${row.symbol}: ${String(err)}`);
    }
  }

  if (created > 0 || updated > 0) {
    import('../dashboard/dashboard.service.js')
      .then((m) => m.invalidateNetWorthCache(userId))
      .catch(() => {});
  }

  return { created, updated, errors };
}

/** Heuristic to infer assetType from a symbol string. */
function inferAssetType(symbol: string): AssetType {
  const cryptoSymbols = new Set([
    'BTC',
    'ETH',
    'BNB',
    'XRP',
    'ADA',
    'SOL',
    'DOT',
    'DOGE',
    'AVAX',
    'MATIC',
    'LTC',
    'LINK',
    'UNI',
    'ATOM',
    'XLM',
    'TRX',
    'ALGO',
    'VET',
  ]);
  if (cryptoSymbols.has(symbol.toUpperCase())) return 'crypto';

  // ETFs typically contain dots or are well-known ETF tickers
  const etfPatterns = /^(VWCE|IWDA|CSPX|SPY|QQQ|VTI|VOO|ARKK|IEMG|AGG)\b/i;
  if (etfPatterns.test(symbol)) return 'etf';

  return 'stock';
}

/**
 * Updates the current price for all holdings with a given symbol, converting
 * from the source currency to each holding's currency. Used by price-update jobs.
 */
export async function updatePriceForSymbol(
  symbol: string,
  priceInSourceCurrency: number,
  sourceCurrency: string,
  /** When the price is from; it does not replace a newer one */
  pricedAt?: Date,
): Promise<void> {
  const holdings = await HoldingModel.find({
    symbol: symbol.toUpperCase(),
    ...(pricedAt && { $nor: [{ priceUpdatedAt: { $gte: pricedAt } }] }),
  })
    .select('_id currency')
    .lean()
    .exec();

  if (holdings.length === 0) return;

  // Fetch rates once from the source currency
  let rates: ExchangeRates = { [sourceCurrency.toUpperCase()]: 1 };
  try {
    rates = await getRates(sourceCurrency.toUpperCase());
  } catch (err) {
    logger.warn(
      { err, symbol, sourceCurrency },
      'Failed to fetch exchange rates; holdings in other currencies keep their last price',
    );
  }

  const now = new Date();

  // Update each holding with its converted price
  for (const holding of holdings) {
    const holdingCurrency = holding.currency.toUpperCase();
    // A stale price is better than one expressed in the wrong currency
    if (rates[holdingCurrency] === undefined) continue;
    const priceInHoldingCurrency = convertWithRates(
      priceInSourceCurrency,
      sourceCurrency,
      holdingCurrency,
      rates,
    );

    await HoldingModel.findByIdAndUpdate(
      holding._id,
      {
        $set: {
          currentPrice: priceInHoldingCurrency,
          priceUpdatedAt: pricedAt ?? now,
        },
      },
      { runValidators: true },
    ).exec();
  }
}

export async function getPortfolioSummary(userId: string): Promise<PortfolioSummary> {
  const holdings = await getUserHoldings(userId);

  const totalValue = holdings.reduce((sum, h) => sum + h.currentValue, 0);
  const totalCost = holdings.reduce((sum, h) => sum + h.totalCost, 0);
  const totalPnl = totalValue - totalCost;
  const totalPnlPercentage = totalCost > 0 ? (totalPnl / totalCost) * 100 : 0;

  // YTD dividends/staking
  const startOfYear = new Date(new Date().getFullYear(), 0, 1);
  const [ytdResult] = await HoldingIncomeModel.aggregate<{ total: number }>([
    {
      $match: {
        userId: new mongoose.Types.ObjectId(userId),
        date: { $gte: startOfYear },
      },
    },
    { $group: { _id: null, total: { $sum: '$amount' } } },
  ]);
  const [importedYtd] = await InvestmentOperationModel.aggregate<{ total: number }>([
    {
      $match: {
        userId: new mongoose.Types.ObjectId(userId),
        type: 'dividend',
        date: { $gte: startOfYear },
      },
    },
    { $group: { _id: null, total: { $sum: '$amount' } } },
  ]);
  const totalDividendsYtd = (ytdResult?.total ?? 0) + (importedYtd?.total ?? 0);

  // Group by assetType
  const byTypeMap = new Map<string, number>();
  for (const h of holdings) {
    const existing = byTypeMap.get(h.assetType) ?? 0;
    byTypeMap.set(h.assetType, existing + h.currentValue);
  }

  const byAssetType = Array.from(byTypeMap.entries()).map(([type, value]) => ({
    type,
    value,
    percentage: totalValue > 0 ? Math.round((value / totalValue) * 10000) / 100 : 0,
  }));

  // Top 5 holdings by current value
  const topHoldings = [...holdings].sort((a, b) => b.currentValue - a.currentValue).slice(0, 5);

  return {
    totalValue,
    totalCost,
    totalPnl,
    totalPnlPercentage: Math.round(totalPnlPercentage * 100) / 100,
    totalDividendsYtd,
    byAssetType,
    topHoldings,
  };
}

export async function addHoldingIncome(
  userId: string,
  holdingId: string,
  dto: AddIncomeDTO,
): Promise<IHoldingIncome> {
  const holding = await holdingRepository.findById(holdingId, userId);
  if (holding === null) {
    throw new HoldingError('HOLDING_NOT_FOUND', 'Holding not found', 404);
  }

  const income = new HoldingIncomeModel({
    holdingId: new mongoose.Types.ObjectId(holdingId),
    userId: new mongoose.Types.ObjectId(userId),
    type: dto.type,
    amount: dto.amount,
    currency: dto.currency,
    date: dto.date,
    notes: dto.notes,
  });

  return income.save();
}

export async function getHoldingIncomeHistory(
  userId: string,
  holdingId: string,
): Promise<IncomeHistory> {
  const holding = await holdingRepository.findById(holdingId, userId);
  if (holding === null) {
    throw new HoldingError('HOLDING_NOT_FOUND', 'Holding not found', 404);
  }

  const typed = await HoldingIncomeModel.find({
    holdingId: new mongoose.Types.ObjectId(holdingId),
    userId: new mongoose.Types.ObjectId(userId),
  })
    .sort({ date: -1 })
    .exec();
  const imported = holding.isin
    ? await InvestmentOperationModel.find({
        userId: holding.userId,
        accountId: holding.accountId,
        isin: holding.isin,
        type: 'dividend',
      }).lean()
    : [];
  const records: IncomeRecord[] = [...typed, ...imported].sort(
    (a, b) => b.date.getTime() - a.date.getTime(),
  );

  const startOfYear = new Date(new Date().getFullYear(), 0, 1);
  const totalYtd = records
    .filter((r) => r.date >= startOfYear)
    .reduce((sum, r) => sum + r.amount, 0);

  return { records, totalYtd };
}
