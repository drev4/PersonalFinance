import mongoose from 'mongoose';
import { AccountModel } from '../accounts/account.model.js';
import { invalidateNetWorthCache } from '../dashboard/dashboard.service.js';
import { HoldingModel, type IHolding } from './holding.model.js';
import { HoldingError, updatePriceForSymbol } from './holding.service.js';
import { getQuote, searchSymbol } from './integrations/finnhub.client.js';
import { getQuoteByIsin } from './integrations/yahoo.client.js';
import {
  InvestmentOperationModel,
  type IInvestmentOperation,
} from './investmentOperation.model.js';
import { getAnnualReturn, getPosition } from './performance.js';

export type ImportedOperation = Omit<
  IInvestmentOperation,
  '_id' | 'userId' | 'accountId' | 'currency'
>;

export interface ImportOperationsDTO {
  accountId: string;
  currency: string;
  operations: ImportedOperation[];
  /** Cents not invested. Without it, the balance of the account does not change */
  cashBalance?: number | undefined;
}

export interface ImportOperationsResult {
  created: number;
  duplicates: number;
  /** Securities the account has now */
  positions: number;
  /** Names of those sold beyond what the files say was bought */
  incomplete: string[];
}

export interface AccountPerformance {
  accountId: string;
  currency: string;
  since: Date;
  /** Cents won or lost, with dividends, commissions and what is already sold */
  gain: number;
  annualReturn: number | null;
  /** Holdings without price, which count as worth nothing */
  unpriced: number;
}

export interface HoldingOperations {
  /** Newest first */
  operations: IInvestmentOperation[];
  gain: number | null;
  annualReturn: number | null;
}

const oid = (id: string): mongoose.Types.ObjectId => new mongoose.Types.ObjectId(id);

function groupByIsin(operations: IInvestmentOperation[]): Map<string, IInvestmentOperation[]> {
  const groups = new Map<string, IInvestmentOperation[]>();
  for (const op of operations) {
    if (op.isin) groups.set(op.isin, [...(groups.get(op.isin) ?? []), op]);
  }
  return groups;
}

const getValue = (holding: IHolding): number =>
  Number(holding.quantity) * (holding.currentPrice ?? 0);

/**
 * Ticker of a US security. Others keep their ISIN: Finnhub only covers the US and is taken to
 * be in dollars, so a European ticker could bring the price of something else.
 */
async function findTicker(isin: string): Promise<string | undefined> {
  if (!isin.startsWith('US')) return undefined;
  const results = await searchSymbol(isin);
  return results.find((r) => /^[A-Z]+$/.test(r.symbol))?.symbol;
}

/** Brings the market price of the holdings that have their ISIN for a symbol. */
export async function updatePriceByIsin(isin: string): Promise<void> {
  const quote = await getQuoteByIsin(isin);
  if (quote) await updatePriceForSymbol(isin, quote.price, quote.currency, new Date(quote.at));
}

/** Leaves the holdings of the account as its operations say. Safe to repeat. */
async function rebuildHoldings(
  userId: string,
  accountId: string,
  currency: string,
): Promise<Pick<ImportOperationsResult, 'positions' | 'incomplete'>> {
  const owner = { userId: oid(userId), accountId: oid(accountId) };
  const operations = await InvestmentOperationModel.find({ ...owner, isin: { $exists: true } })
    .sort({ date: 1 })
    .lean<IInvestmentOperation[]>();
  let positions = 0;
  const incomplete: string[] = [];

  for (const [isin, group] of groupByIsin(operations)) {
    if (!group.some((op) => op.type === 'buy' || op.type === 'sell')) continue;
    const position = getPosition(group);
    // Newest first: names change over time
    const details = group.filter((op) => op.type === 'buy' || op.type === 'sell').reverse();
    const name = details.find((op) => op.name)?.name;
    if (position.isIncomplete) incomplete.push(name ?? isin);

    if (position.quantity === 0) {
      await HoldingModel.deleteOne({ ...owner, isin });
      continue;
    }
    positions += 1;
    const existing = await HoldingModel.findOne({ ...owner, isin }).lean<IHolding>();
    const hasTicker = existing !== null && existing.symbol !== isin;
    const ticker = hasTicker ? undefined : await findTicker(isin);
    // A newer price, from the market or typed by the user, wins over the one of the last trade
    const isNewerPrice =
      position.lastPriceAt !== undefined &&
      (!existing?.priceUpdatedAt || existing.priceUpdatedAt < position.lastPriceAt);

    await HoldingModel.updateOne(
      { ...owner, isin },
      {
        $set: {
          quantity: String(position.quantity),
          averageBuyPrice: position.cost / position.quantity,
          currency,
          ...(name && { name }),
          ...(!hasTicker && { symbol: ticker ?? isin }),
          ...(isNewerPrice && {
            currentPrice: position.lastPrice,
            priceUpdatedAt: position.lastPriceAt,
          }),
        },
        $setOnInsert: {
          source: 'csv_import',
          assetType: details.find((op) => op.assetType)?.assetType ?? 'stock',
          exchange: details.find((op) => op.exchange)?.exchange,
        },
      },
      { upsert: true, runValidators: true },
    );
    if (!hasTicker && !ticker) await updatePriceByIsin(isin);
    const quote = ticker ? await getQuote(ticker) : null;
    if (ticker && quote && quote.c > 0) {
      await updatePriceForSymbol(ticker, Math.round(quote.c * 100), 'USD');
    }
  }
  return { positions, incomplete };
}

/** Saves the movements it does not have yet and updates the holdings of the account. */
export async function importOperations(
  userId: string,
  { accountId, currency, operations, cashBalance }: ImportOperationsDTO,
): Promise<ImportOperationsResult> {
  const owner = { userId: oid(userId), accountId: oid(accountId) };
  const account = await AccountModel.findOne({
    _id: owner.accountId,
    userId: owner.userId,
    type: 'investment',
    isActive: true,
  }).lean();
  if (!account) throw new HoldingError('ACCOUNT_NOT_FOUND', 'Investment account not found', 404);
  if (account.currency !== currency) {
    throw new HoldingError('CURRENCY_MISMATCH', 'The account is in another currency');
  }

  const { upsertedCount } = await InvestmentOperationModel.bulkWrite(
    operations.map((op) => ({
      updateOne: {
        filter: { accountId: owner.accountId, externalId: op.externalId },
        update: { $setOnInsert: { ...op, userId: owner.userId, currency } },
        upsert: true,
      },
    })),
    { ordered: false },
  );
  const result = await rebuildHoldings(userId, accountId, currency);
  if (cashBalance !== undefined) {
    await AccountModel.updateOne(
      { _id: owner.accountId },
      { $set: { currentBalance: cashBalance } },
    );
  }
  await invalidateNetWorthCache(userId);
  return { created: upsertedCount, duplicates: operations.length - upsertedCount, ...result };
}

/** What each account with imported trades has won or lost, leaving out deposits. */
export async function getPerformance(
  userId: string,
  now = new Date(),
): Promise<AccountPerformance[]> {
  const [operations, holdings] = await Promise.all([
    InvestmentOperationModel.find({
      userId: oid(userId),
      type: { $nin: ['deposit', 'withdrawal'] },
    })
      .sort({ date: 1 })
      .lean<IInvestmentOperation[]>(),
    HoldingModel.find({ userId: oid(userId), isin: { $exists: true } }).lean<IHolding[]>(),
  ]);
  const accounts = new Map<string, IInvestmentOperation[]>();
  for (const op of operations) {
    const id = op.accountId.toHexString();
    accounts.set(id, [...(accounts.get(id) ?? []), op]);
  }

  return [...accounts].flatMap(([accountId, ops]) => {
    const firstTrade = ops.find((op) => op.type === 'buy' || op.type === 'sell');
    // Without the purchases, a sale would look like pure gain
    if (!firstTrade || [...groupByIsin(ops).values()].some((g) => getPosition(g).isIncomplete)) {
      return [];
    }
    const own = holdings.filter((h) => h.accountId.toHexString() === accountId);
    const value = own.reduce((sum, h) => sum + getValue(h), 0);
    return [
      {
        accountId,
        currency: firstTrade.currency,
        since: firstTrade.date,
        gain: Math.round(ops.reduce((sum, op) => sum + op.amount, 0) + value),
        annualReturn: getAnnualReturn(ops, value, now),
        unpriced: own.filter((h) => !h.currentPrice).length,
      },
    ];
  });
}

/** Dated movements of a holding that came from a file; empty for the rest. */
export async function getHoldingOperations(
  userId: string,
  holdingId: string,
  now = new Date(),
): Promise<HoldingOperations> {
  const holding = await HoldingModel.findOne({
    _id: oid(holdingId),
    userId: oid(userId),
  }).lean<IHolding>();
  if (!holding) throw new HoldingError('HOLDING_NOT_FOUND', 'Holding not found', 404);

  const operations = holding.isin
    ? await InvestmentOperationModel.find({
        userId: holding.userId,
        accountId: holding.accountId,
        isin: holding.isin,
      })
        .sort({ date: -1 })
        .lean<IInvestmentOperation[]>()
    : [];
  if (operations.length === 0 || !holding.currentPrice || getPosition(operations).isIncomplete) {
    return { operations, gain: null, annualReturn: null };
  }
  const value = getValue(holding);
  return {
    operations,
    gain: Math.round(operations.reduce((sum, op) => sum + op.amount, 0) + value),
    annualReturn: getAnnualReturn(operations, value, now),
  };
}
