import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../config/redis.js', async () => {
  const { default: IORedisMock } = await import('ioredis-mock');
  const instance = new IORedisMock();
  return { getRedisClient: () => instance };
});

import { AccountModel } from '../../modules/accounts/account.model.js';
import { TransactionModel } from '../../modules/transactions/transaction.model.js';
import {
  createRecurringTemplate,
  getCashflow,
  removeRecurring,
} from '../../modules/transactions/transaction.repository.js';
import { getTransactions } from '../../modules/transactions/transaction.service.js';
import { advanceDate, processRecurringTransactions } from '../recurringTransactions.job.js';

const USER_ID = new mongoose.Types.ObjectId().toHexString();
const day = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);
const isoDay = (date: Date): string => date.toISOString().slice(0, 10);

let mongod: MongoMemoryReplSet;
let accountId: string;

beforeAll(async () => {
  mongod = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(mongod.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

beforeEach(async () => {
  await AccountModel.deleteMany({});
  await TransactionModel.deleteMany({});
  const account = await AccountModel.create({
    userId: USER_ID,
    name: 'Main',
    type: 'checking',
    currency: 'EUR',
    currentBalance: 10_000,
    initialBalance: 10_000,
  });
  accountId = account._id.toHexString();
});

async function makeTemplate(nextDate: Date, endDate?: Date): Promise<string> {
  const template = await createRecurringTemplate({
    userId: USER_ID,
    accountId,
    type: 'expense',
    amount: 1_000,
    currency: 'EUR',
    description: 'Rent',
    frequency: 'monthly',
    interval: 1,
    nextDate,
    endDate,
  });
  return template._id.toHexString();
}

async function balance(): Promise<number | undefined> {
  return (await AccountModel.findById(accountId).exec())?.currentBalance;
}

describe('advanceDate()', () => {
  it('clamps to the end of short months and returns to the anchor day', () => {
    const feb = advanceDate(day('2027-01-31'), 'monthly', 1, 31);
    expect(isoDay(feb)).toBe('2027-02-28');
    expect(isoDay(advanceDate(feb, 'monthly', 1, 31))).toBe('2027-03-31');
  });

  it('handles Feb 29 on yearly schedules', () => {
    expect(isoDay(advanceDate(day('2028-02-29'), 'yearly', 1))).toBe('2029-02-28');
  });
});

describe('processRecurringTransactions()', () => {
  it('catches up every missed occurrence and updates the balance', async () => {
    const id = await makeTemplate(day('2027-01-31'));

    const result = await processRecurringTransactions(day('2027-04-01'));

    expect(result).toEqual({ created: 3, errors: 0 });
    expect(await balance()).toBe(7_000);
    const { data } = await getTransactions(USER_ID, {});
    expect(data.map((t) => isoDay(t.date))).toEqual(['2027-03-31', '2027-02-28', '2027-01-31']);
    const template = await TransactionModel.findById(id).exec();
    expect(isoDay(template!.recurring!.nextDate)).toBe('2027-04-30');
  });

  it('is idempotent within the same day', async () => {
    await makeTemplate(day('2027-01-10'));
    await processRecurringTransactions(day('2027-01-10'));
    await processRecurringTransactions(day('2027-01-10'));
    expect(await balance()).toBe(9_000);
  });

  it('stops at endDate and removes the finished template', async () => {
    const id = await makeTemplate(day('2027-01-10'), day('2027-02-15'));
    const result = await processRecurringTransactions(day('2027-06-01'));
    expect(result.created).toBe(2);
    expect(await TransactionModel.findById(id).exec()).toBeNull();
  });
});

describe('recurring templates', () => {
  it('are not counted as movements, and deleting one leaves nothing behind', async () => {
    const id = await makeTemplate(new Date());

    expect((await getTransactions(USER_ID, {})).meta.total).toBe(0);
    expect(await getCashflow(USER_ID, 1)).toEqual([]);

    expect(await removeRecurring(id, USER_ID)).toBe(true);
    expect(await TransactionModel.countDocuments({})).toBe(0);
  });
});
