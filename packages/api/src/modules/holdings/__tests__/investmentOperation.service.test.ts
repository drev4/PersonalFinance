import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../config/redis.js', async () => {
  const { default: IORedisMock } = await import('ioredis-mock');
  const instance = new IORedisMock();
  return { getRedisClient: () => instance };
});
vi.mock('../../../services/currency.service.js', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getRates: async () => ({ USD: 1, EUR: 0.8 }),
}));
vi.mock('../integrations/coinmarketcap.client.js', () => ({
  getLatestQuotes: vi.fn(),
  searchCrypto: vi.fn(),
}));
vi.mock('../integrations/finnhub.client.js', () => ({
  getQuote: vi.fn().mockResolvedValue({ c: 150 }),
  searchSymbol: vi.fn().mockResolvedValue([{ symbol: 'ACME.MX' }, { symbol: 'ACME' }]),
}));
vi.mock('../integrations/yahoo.client.js', () => ({
  getQuoteByIsin: vi.fn().mockResolvedValue(null),
}));

import { AccountModel } from '../../accounts/account.model.js';
import { HoldingModel } from '../holding.model.js';
import {
  deleteHolding,
  getHoldingIncomeHistory,
  getUserHoldings,
  updateHolding,
} from '../holding.service.js';
import { getQuoteByIsin } from '../integrations/yahoo.client.js';
import { InvestmentOperationModel } from '../investmentOperation.model.js';
import {
  getHoldingOperations,
  getPerformance,
  importOperations,
  updatePriceByIsin,
  type ImportedOperation,
} from '../investmentOperation.service.js';
import { getAnnualReturn, getPosition } from '../performance.js';

const USER = new mongoose.Types.ObjectId().toHexString();
const FUND = 'IE0000000025';
const STOCK = 'US0000000019';
let mongod: MongoMemoryServer;
let accountId: string;
let nextId = 0;

const op = (
  type: ImportedOperation['type'],
  day: string,
  amount: number,
  extra: Partial<ImportedOperation> = {},
): ImportedOperation => ({
  externalId: `op-${(nextId += 1)}`,
  type,
  date: new Date(`${day}T10:00:00.000Z`),
  amount,
  ...extra,
});
const run = (operations: ImportedOperation[], cashBalance?: number) =>
  importOperations(USER, { accountId, currency: 'EUR', operations, cashBalance });

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Promise.all([HoldingModel.init(), InvestmentOperationModel.init()]);
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});
beforeEach(async () => {
  await Promise.all([
    HoldingModel.deleteMany({}),
    AccountModel.deleteMany({}),
    InvestmentOperationModel.deleteMany({}),
  ]);
  const account = await AccountModel.create({
    userId: USER,
    name: 'Bróker',
    type: 'investment',
    currency: 'EUR',
    currentBalance: 500000,
  });
  accountId = account._id.toHexString();
});

describe('getPosition()', () => {
  it('keeps the average cost of what is left and the last price without costs', () => {
    const position = getPosition([
      op('sell', '2025-01-03', 29900, { quantity: 2, costs: 100 }),
      op('buy', '2025-01-01', -10100, { quantity: 1, costs: 100 }),
      op('buy', '2025-01-02', -30100, { quantity: 3, costs: 100 }),
    ]);
    expect(position).toMatchObject({ quantity: 2, cost: 20100, lastPrice: 15000 });
    expect(position.isIncomplete).toBe(false);
  });

  it('notices a sale without its purchase', () => {
    expect(getPosition([op('sell', '2025-01-03', 100, { quantity: 1 })])).toMatchObject({
      quantity: 0,
      isIncomplete: true,
    });
  });
});

describe('getAnnualReturn()', () => {
  const now = new Date('2026-01-01T00:00:00.000Z');
  const flow = (day: string, amount: number) => ({ date: new Date(day), amount });

  it('depends on when the money went in', () => {
    expect(getAnnualReturn([flow('2024-01-01', -10000)], 12100, now)).toBeCloseTo(10, 1);
    const later = [flow('2024-01-01', -5000), flow('2025-07-01', -5000)];
    expect(getAnnualReturn(later, 12100, now)).toBeGreaterThan(15);
  });

  it('is not given under a year', () => {
    expect(getAnnualReturn([flow('2025-06-01', -10000)], 12100, now)).toBeNull();
  });
});

describe('importOperations()', () => {
  it('builds the holdings, keeps the dates and does not repeat anything', async () => {
    const operations = [
      op('buy', '2024-02-01', -50000, { isin: FUND, name: 'Fondo', quantity: 39.83 }),
      op('buy', '2024-03-01', -50000, { isin: FUND, name: 'Fondo', quantity: 41.22 }),
      op('deposit', '2024-01-01', 100000),
    ];
    expect(await run(operations, 0)).toEqual({
      created: 3,
      duplicates: 0,
      positions: 1,
      incomplete: [],
    });
    expect(await run(operations)).toMatchObject({ created: 0, duplicates: 3, positions: 1 });

    const [holding, ...others] = await getUserHoldings(USER);
    expect(others).toHaveLength(0);
    expect(holding).toMatchObject({
      symbol: FUND,
      name: 'Fondo',
      quantity: '81.05',
      totalCost: 100000,
      priceUpdatedAt: new Date('2024-03-01T10:00:00.000Z'),
    });
    expect((await AccountModel.findById(accountId))?.currentBalance).toBe(0);
    const { operations: saved } = await getHoldingOperations(USER, String(holding!._id));
    expect(saved.map((o) => o.date.toISOString().slice(0, 10))).toEqual([
      '2024-03-01',
      '2024-02-01',
    ]);
  });

  it('prices US securities in the currency of the account', async () => {
    await run([op('buy', '2024-02-01', -10000, { isin: STOCK, name: 'Acme', quantity: 1 })]);
    expect((await getUserHoldings(USER))[0]).toMatchObject({ symbol: 'ACME', currentPrice: 12000 });
  });

  it('prices the rest by ISIN, dated when the price is from', async () => {
    const at = '2026-12-30T16:00:00.000Z';
    vi.mocked(getQuoteByIsin).mockResolvedValueOnce({ price: 15000, currency: 'USD', at });
    await run([op('buy', '2024-02-01', -10000, { isin: FUND, quantity: 1 })]);
    const priced = { currentPrice: 12000, priceUpdatedAt: new Date(at) };
    expect((await getUserHoldings(USER))[0]).toMatchObject(priced);

    const older = { price: 1, currency: 'USD', at: '2026-12-29T16:00:00.000Z' };
    vi.mocked(getQuoteByIsin).mockResolvedValueOnce(older);
    await updatePriceByIsin(FUND);
    expect((await getUserHoldings(USER))[0]).toMatchObject(priced);
  });

  it('respects a newer price typed by the user', async () => {
    const operations = [op('buy', '2024-02-01', -10000, { isin: FUND, quantity: 1 })];
    await run(operations);
    const id = String((await getUserHoldings(USER))[0]!._id);
    await updateHolding(USER, id, { currentPrice: 13000 });
    await run(operations);
    expect((await getUserHoldings(USER))[0]?.currentPrice).toBe(13000);
  });

  it('forgets what is sold, but not in the return, which leaves deposits out', async () => {
    await run([
      op('deposit', '2024-01-01', 999999),
      op('buy', '2024-02-01', -10000, { isin: STOCK, quantity: 1 }),
      op('dividend', '2024-03-01', 300, { isin: STOCK }),
      op('sell', '2024-04-01', 12000, { isin: STOCK, quantity: 1 }),
      op('fee', '2024-05-01', -250),
    ]);
    expect(await getUserHoldings(USER)).toHaveLength(0);
    expect(await getPerformance(USER)).toMatchObject([{ accountId, gain: 2050, unpriced: 0 }]);
  });

  it('warns of missing purchases and gives no return for them', async () => {
    const result = await run([
      op('sell', '2024-04-01', 12000, { isin: STOCK, name: 'Acme', quantity: 1 }),
    ]);
    expect(result.incomplete).toEqual(['Acme']);
    expect(await getPerformance(USER)).toEqual([]);
  });

  it('shows imported dividends, and deleting the holding deletes its movements', async () => {
    const operations = [
      op('buy', '2024-02-01', -10000, { isin: FUND, quantity: 1 }),
      op('dividend', '2024-03-01', 300, { isin: FUND }),
    ];
    await run(operations);
    const id = String((await getUserHoldings(USER))[0]!._id);
    expect((await getHoldingIncomeHistory(USER, id)).records).toMatchObject([{ amount: 300 }]);

    await deleteHolding(USER, id);
    expect(await InvestmentOperationModel.countDocuments()).toBe(0);
    expect(await run(operations)).toMatchObject({ created: 2, positions: 1 });
  });

  it('rejects accounts of others and in another currency', async () => {
    const operations = [op('fee', '2024-05-01', -250)];
    const other = new mongoose.Types.ObjectId().toHexString();
    await expect(
      importOperations(other, { accountId, currency: 'EUR', operations }),
    ).rejects.toMatchObject({ code: 'ACCOUNT_NOT_FOUND' });
    await expect(
      importOperations(USER, { accountId, currency: 'USD', operations }),
    ).rejects.toMatchObject({ code: 'CURRENCY_MISMATCH' });
  });
});
