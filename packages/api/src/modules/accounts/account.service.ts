import mongoose from 'mongoose';
import { pino } from 'pino';
import { convertWithRates, getRates } from '../../services/currency.service.js';
import { invalidateNetWorthCache } from '../dashboard/dashboard.service.js';
import type { ITransaction } from '../transactions/transaction.model.js';
import { TransactionModel } from '../transactions/transaction.model.js';
import type { IAccount } from './account.model.js';
import {
  findByUser,
  findById,
  create,
  update,
  updateBalance,
  archive,
  getNetWorth as repoGetNetWorth,
  type CreateAccountDTO,
  type UpdateAccountDTO,
  type NetWorthSummary,
} from './account.repository.js';

const logger = pino({ name: 'account.service' });

export class AccountError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly statusCode: number = 400,
  ) {
    super(message);
    this.name = 'AccountError';
  }
}

/**
 * Value of the holdings of each investment or crypto account, by account id, in cents of the
 * account's currency. Accounts without holdings are left out.
 */
async function getHoldingsValue(
  userId: string,
  accounts: IAccount[],
): Promise<Map<string, number>> {
  const totals = new Map<string, number>();
  const currencies = new Map(
    accounts
      .filter((acc) => acc.type === 'investment' || acc.type === 'crypto')
      .map((acc) => [acc._id.toHexString(), acc.currency.toUpperCase()]),
  );
  if (currencies.size === 0) return totals;

  const { HoldingModel } = await import('../holdings/holding.model.js');
  const holdings = await HoldingModel.find({
    userId: new mongoose.Types.ObjectId(userId),
    accountId: { $in: [...currencies.keys()].map((id) => new mongoose.Types.ObjectId(id)) },
  })
    .lean()
    .exec();

  for (const h of holdings) {
    const accountId = h.accountId.toHexString();
    const from = (h.currency ?? '').toUpperCase();
    const to = currencies.get(accountId) ?? from;
    let value = Math.round(parseFloat(h.quantity) * (h.currentPrice ?? 0));
    if (from !== to && value !== 0) {
      try {
        value = convertWithRates(value, from, to, await getRates(to));
      } catch (err) {
        logger.warn({ err, from, to }, 'Failed to fetch exchange rates; holding left unconverted');
      }
    }
    totals.set(accountId, (totals.get(accountId) ?? 0) + value);
  }
  return totals;
}

/** Adds the value of their holdings to the balance of investment and crypto accounts. */
async function withHoldings(userId: string, accounts: IAccount[]): Promise<IAccount[]> {
  try {
    const totals = await getHoldingsValue(userId, accounts);
    return accounts.map((acc) => {
      const value = totals.get(acc._id.toHexString());
      if (value === undefined) return acc;
      // A plain copy, so the stored balance is not touched
      const doc = acc.toObject ? acc.toObject() : acc;
      return { ...doc, currentBalance: doc.currentBalance + value } as unknown as IAccount;
    });
  } catch (err) {
    logger.warn({ err, userId }, 'Failed to add the holdings to the account balances');
    return accounts;
  }
}

export async function getUserAccounts(userId: string): Promise<IAccount[]> {
  return withHoldings(userId, await findByUser(userId));
}

export async function getAccountById(userId: string, accountId: string): Promise<IAccount | null> {
  const account = await findById(accountId, userId);
  if (!account) return null;
  const [enriched] = await withHoldings(userId, [account]);
  return enriched ?? account;
}

export async function createAccount(userId: string, dto: CreateAccountDTO): Promise<IAccount> {
  const account = await create({ ...dto, userId });
  void invalidateNetWorthCache(userId);
  return account;
}

export async function updateAccount(
  userId: string,
  accountId: string,
  dto: UpdateAccountDTO,
): Promise<IAccount> {
  const existing = await findById(accountId, userId);
  if (existing === null || !existing.isActive) {
    throw new AccountError('ACCOUNT_NOT_FOUND', 'Account not found', 404);
  }

  const updated = await update(accountId, userId, dto);
  if (updated === null) {
    throw new AccountError('ACCOUNT_NOT_FOUND', 'Account not found', 404);
  }
  void invalidateNetWorthCache(userId);
  return updated;
}

export async function adjustBalance(
  userId: string,
  accountId: string,
  newBalance: number,
  note?: string,
): Promise<{ account: IAccount; transaction: ITransaction }> {
  const account = await findById(accountId, userId);
  if (account === null || !account.isActive) {
    throw new AccountError('ACCOUNT_NOT_FOUND', 'Account not found', 404);
  }

  // The balance people see, and type here, includes the holdings; the stored one does not
  const holdingsValue = (await getHoldingsValue(userId, [account])).get(accountId) ?? 0;
  const storedBalance = newBalance - holdingsValue;
  const diff = storedBalance - account.currentBalance;

  const session = await mongoose.startSession();
  let updatedAccount: IAccount;
  let adjustmentTx: ITransaction;

  try {
    await session.withTransaction(async () => {
      await updateBalance(accountId, userId, storedBalance, session);

      const freshAccount = await findById(accountId, userId, session);
      if (freshAccount === null) {
        throw new AccountError('ACCOUNT_NOT_FOUND', 'Account not found', 404);
      }
      updatedAccount = freshAccount;

      const tx = new TransactionModel({
        userId: new mongoose.Types.ObjectId(userId),
        accountId: new mongoose.Types.ObjectId(accountId),
        type: 'adjustment',
        amount: Math.abs(diff),
        direction: diff < 0 ? 'out' : 'in',
        currency: account.currency,
        date: new Date(),
        description: note ?? 'Balance adjustment',
        source: 'adjustment',
        tags: [],
      });
      adjustmentTx = await tx.save({ session });
    });
  } finally {
    await session.endSession();
  }

  void invalidateNetWorthCache(userId);
  const [enriched] = await withHoldings(userId, [updatedAccount!]);
  return { account: enriched ?? updatedAccount!, transaction: adjustmentTx! };
}

export async function archiveAccount(userId: string, accountId: string): Promise<void> {
  const existing = await findById(accountId, userId);
  if (existing === null) {
    throw new AccountError('ACCOUNT_NOT_FOUND', 'Account not found', 404);
  }

  const archived = await archive(accountId, userId);
  if (!archived) {
    throw new AccountError('ACCOUNT_NOT_FOUND', 'Account not found or already archived', 404);
  }
  void invalidateNetWorthCache(userId);
}

export async function getNetWorth(userId: string): Promise<NetWorthSummary> {
  return repoGetNetWorth(userId);
}
