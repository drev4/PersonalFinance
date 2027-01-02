import mongoose from 'mongoose';
import {
  countOwned,
  findById as findAccountById,
  incrementBalance,
  updateBalance,
} from '../accounts/account.repository.js';
import { invalidateNetWorthCache } from '../dashboard/dashboard.service.js';
import { CategoryRuleModel, type ICategoryRule } from './categoryRule.model.js';
import type { ITransaction } from './transaction.model.js';
import { TransactionModel } from './transaction.model.js';
import {
  findMany,
  findById,
  create,
  createMany,
  update,
  hardDelete,
  findDistinctTags,
  findTransferCounterpart,
  MAX_PAGE_SIZE,
  getSpendingByCategory as repoGetSpendingByCategory,
  getCashflow as repoGetCashflow,
  type TransactionFilters,
  type CreateTransactionDTO,
  type UpdateTransactionDTO,
  type CategorySpending,
  type CashflowData,
} from './transaction.repository.js';

export class TransactionError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly statusCode: number = 400,
  ) {
    super(message);
    this.name = 'TransactionError';
  }
}

export interface PaginatedResult<T> {
  data: T[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface CreateTransferDTO {
  fromAccountId: string;
  toAccountId: string;
  amount: number;
  date: Date;
  description: string;
  currency?: string;
  exchangeRate?: number;
  tags?: string[];
}

// ---- Helpers -----------------------------------------------------------------

/** Signed effect, in cents, that a transaction has on the balance of its account. */
export function balanceEffect(tx: {
  type: ITransaction['type'];
  amount: number;
  direction?: ITransaction['direction'];
  skipsBalance?: boolean;
}): number {
  if (tx.skipsBalance) return 0;
  switch (tx.type) {
    case 'income':
      return tx.amount;
    case 'adjustment':
      return tx.direction === 'out' ? -tx.amount : tx.amount;
    case 'expense':
    case 'transfer': // debit side; the credit side is stored as `income`
      return -tx.amount;
  }
}

async function applyBalanceDelta(
  accountId: string,
  userId: string,
  delta: number,
  session: mongoose.ClientSession,
): Promise<void> {
  const found = await incrementBalance(accountId, userId, delta, session);
  if (!found) {
    throw new TransactionError('ACCOUNT_NOT_FOUND', 'Account not found', 404);
  }
}

async function inTransaction(
  work: (session: mongoose.ClientSession) => Promise<void>,
): Promise<void> {
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(() => work(session));
  } finally {
    await session.endSession();
  }
}

/** Inserts a transaction and moves the account balance within an open session. */
export async function recordTransaction(
  dto: CreateTransactionDTO,
  session: mongoose.ClientSession,
): Promise<ITransaction> {
  const tx = await create(dto, session);
  await applyBalanceDelta(dto.accountId, dto.userId, balanceEffect(dto), session);
  return tx;
}

// ---- Service methods ---------------------------------------------------------

export async function getTransactions(
  userId: string,
  filters: TransactionFilters,
): Promise<PaginatedResult<ITransaction>> {
  const page = Math.max(1, filters.page ?? 1);
  const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, filters.limit ?? 50));

  const { data, total } = await findMany(userId, { ...filters, page, limit });

  return {
    data,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function getTransaction(userId: string, transactionId: string): Promise<ITransaction> {
  const tx = await findById(transactionId, userId);
  if (tx === null) {
    throw new TransactionError('TRANSACTION_NOT_FOUND', 'Transaction not found', 404);
  }
  return tx;
}

export async function createTransaction(
  userId: string,
  dto: CreateTransactionDTO,
): Promise<ITransaction> {
  // Auto-categorise if no category provided
  let categoryId = dto.categoryId;
  if (categoryId === undefined) {
    const autoCategory = await applyCategoryRule(dto.description, userId);
    if (autoCategory !== null) {
      categoryId = autoCategory;
    }
  }

  let tx: ITransaction;
  await inTransaction(async (session) => {
    tx = await recordTransaction({ ...dto, userId, categoryId }, session);
  });

  void invalidateNetWorthCache(userId);
  return tx!;
}

export async function createTransfer(
  userId: string,
  dto: CreateTransferDTO,
): Promise<{ from: ITransaction; to: ITransaction }> {
  // Validate both accounts belong to the user
  const [fromAccount, toAccount] = await Promise.all([
    findAccountById(dto.fromAccountId, userId),
    findAccountById(dto.toAccountId, userId),
  ]);

  if (fromAccount === null || !fromAccount.isActive) {
    throw new TransactionError('ACCOUNT_NOT_FOUND', 'Source account not found', 404);
  }

  if (toAccount === null || !toAccount.isActive) {
    throw new TransactionError('ACCOUNT_NOT_FOUND', 'Destination account not found', 404);
  }

  if (dto.fromAccountId === dto.toAccountId) {
    throw new TransactionError('SAME_ACCOUNT_TRANSFER', 'Cannot transfer to the same account', 400);
  }

  const fromCurrency = dto.currency ?? fromAccount.currency;
  const toCurrency = toAccount.currency;
  const isCrossCurrency = fromCurrency !== toCurrency;

  if (isCrossCurrency && (dto.exchangeRate === undefined || dto.exchangeRate <= 0)) {
    throw new TransactionError(
      'EXCHANGE_RATE_REQUIRED',
      'Exchange rate is required for transfers between accounts with different currencies',
      400,
    );
  }

  const toAmount = isCrossCurrency ? Math.round(dto.amount * dto.exchangeRate!) : dto.amount;

  const transferGroupId = new mongoose.Types.ObjectId();
  const shared = {
    userId,
    date: dto.date,
    description: dto.description,
    tags: dto.tags ?? [],
    source: 'manual' as const,
    transferGroupId,
  };
  let fromTx: ITransaction;
  let toTx: ITransaction;

  await inTransaction(async (session) => {
    fromTx = await recordTransaction(
      {
        ...shared,
        accountId: dto.fromAccountId,
        type: 'transfer',
        amount: dto.amount,
        currency: fromCurrency,
        transferToAccountId: dto.toAccountId,
        exchangeRate: dto.exchangeRate,
      },
      session,
    );
    toTx = await recordTransaction(
      {
        ...shared,
        accountId: dto.toAccountId,
        type: 'income',
        amount: toAmount,
        currency: toCurrency,
        transferToAccountId: dto.fromAccountId,
        exchangeRate: dto.exchangeRate !== undefined ? 1 / dto.exchangeRate : undefined,
      },
      session,
    );
  });

  void invalidateNetWorthCache(userId);
  return { from: fromTx!, to: toTx! };
}

/** Updates one document and shifts its account balance by the change in amount. */
async function updateWithBalance(
  existing: ITransaction,
  userId: string,
  dto: UpdateTransactionDTO,
  session: mongoose.ClientSession,
): Promise<ITransaction> {
  const delta =
    dto.amount !== undefined
      ? balanceEffect({ ...existing, amount: dto.amount }) - balanceEffect(existing)
      : 0;
  if (delta !== 0) {
    await applyBalanceDelta(existing.accountId.toHexString(), userId, delta, session);
  }

  const updated = await update(existing._id.toHexString(), userId, dto, session);
  if (updated === null) {
    throw new TransactionError('TRANSACTION_NOT_FOUND', 'Transaction not found', 404);
  }
  return updated;
}

export async function updateTransaction(
  userId: string,
  transactionId: string,
  dto: UpdateTransactionDTO,
): Promise<ITransaction> {
  const existing = await getTransaction(userId, transactionId);
  const counterpart = await findTransferCounterpart(existing);

  let updated: ITransaction;
  await inTransaction(async (session) => {
    updated = await updateWithBalance(existing, userId, dto, session);

    if (counterpart !== null) {
      // Each leg stores the rate towards the other one
      const amount =
        dto.amount !== undefined
          ? Math.round(dto.amount * (existing.exchangeRate ?? 1))
          : undefined;
      await updateWithBalance(
        counterpart,
        userId,
        { amount, date: dto.date, description: dto.description, tags: dto.tags },
        session,
      );
    }
  });

  void invalidateNetWorthCache(userId);
  return updated!;
}

/** Deletes a transaction (both legs if it is a transfer) and reverts its balance effect. */
export async function deleteTransaction(userId: string, transactionId: string): Promise<void> {
  const existing = await getTransaction(userId, transactionId);
  const counterpart = await findTransferCounterpart(existing);

  await inTransaction(async (session) => {
    for (const tx of counterpart !== null ? [existing, counterpart] : [existing]) {
      await applyBalanceDelta(tx.accountId.toHexString(), userId, -balanceEffect(tx), session);
      await hardDelete(tx._id.toHexString(), userId, session);
    }
  });

  void invalidateNetWorthCache(userId);
}

/** `finalBalance` is what the account is left with, for movements that all belong to it. */
export async function bulkCreate(
  userId: string,
  transactions: CreateTransactionDTO[],
  finalBalance?: number,
): Promise<{ created: number; duplicates: number }> {
  if (transactions.length === 0) {
    return { created: 0, duplicates: 0 };
  }

  const accountIds = [...new Set(transactions.map((t) => t.accountId))];
  if ((await countOwned(accountIds, userId)) !== accountIds.length) {
    throw new TransactionError('ACCOUNT_NOT_FOUND', 'Account not found', 404);
  }

  // Collect externalIds that have a value
  const externalIds = transactions
    .filter(
      (t): t is CreateTransactionDTO & { externalId: string } =>
        t.externalId !== undefined && t.externalId.trim() !== '',
    )
    .map((t) => t.externalId);

  // Find already-existing externalIds for this user
  const existingExternalIds = new Set<string>();
  if (externalIds.length > 0) {
    const existing = await TransactionModel.find({
      userId: new mongoose.Types.ObjectId(userId),
      externalId: { $in: externalIds },
    })
      .select('externalId')
      .exec();

    for (const doc of existing) {
      if (doc.externalId !== undefined) {
        existingExternalIds.add(doc.externalId);
      }
    }
  }

  const toInsert = transactions.filter((t) => {
    if (t.externalId === undefined || t.externalId.trim() === '') return true;
    if (existingExternalIds.has(t.externalId)) return false;
    existingExternalIds.add(t.externalId); // also skip repeats within the same batch
    return true;
  });

  const duplicates = transactions.length - toInsert.length;

  // With a final balance, importing again still corrects the one of the account
  if (toInsert.length === 0 && finalBalance === undefined) {
    return { created: 0, duplicates };
  }

  const rules = await findActiveRules(userId);
  const deltas = new Map<string, number>();
  for (const t of toInsert) {
    deltas.set(t.accountId, (deltas.get(t.accountId) ?? 0) + balanceEffect(t));
  }

  await inTransaction(async (session) => {
    await createMany(
      toInsert.map((t) => ({
        ...t,
        userId,
        categoryId: t.categoryId ?? matchCategoryRule(rules, t.description) ?? undefined,
      })),
      session,
    );
    for (const [accountId, delta] of deltas) {
      await applyBalanceDelta(accountId, userId, delta, session);
    }
    if (finalBalance !== undefined) {
      await updateBalance(accountIds[0]!, userId, finalBalance, session);
    }
  });

  void invalidateNetWorthCache(userId);

  return { created: toInsert.length, duplicates };
}

async function findActiveRules(userId: string): Promise<ICategoryRule[]> {
  return CategoryRuleModel.find({
    userId: new mongoose.Types.ObjectId(userId),
    isActive: true,
  })
    .sort({ priority: -1 })
    .exec();
}

/** The category of the first rule that matches; `rules` come sorted by priority. */
function matchCategoryRule(rules: ICategoryRule[], description: string): string | null {
  const text = description.toLowerCase();

  for (const rule of rules) {
    // Keywords are literal text typed by the user, never regex patterns
    const matched = rule.keywords.some((keyword) => text.includes(keyword.toLowerCase()));

    if (matched) {
      return rule.categoryId.toHexString();
    }
  }

  return null;
}

export async function applyCategoryRule(
  description: string,
  userId: string,
): Promise<string | null> {
  return matchCategoryRule(await findActiveRules(userId), description);
}

export async function getSpendingByCategory(
  userId: string,
  from: Date,
  to: Date,
): Promise<CategorySpending[]> {
  return repoGetSpendingByCategory(userId, from, to);
}

export async function getCashflow(userId: string, months: number): Promise<CashflowData[]> {
  return repoGetCashflow(userId, months);
}

export async function getDistinctTags(userId: string): Promise<string[]> {
  return findDistinctTags(userId);
}
