import mongoose from 'mongoose';
import { escapeRegex } from '../../utils/sanitize.js';
import {
  TransactionModel,
  type ITransaction,
  type TransactionType,
  type TransactionSource,
  type RecurringFrequency,
} from './transaction.model.js';

/**
 * Matches actual movements only. Recurring templates live in the same collection
 * but never touched a balance: each occurrence is generated as its own document.
 */
export const NOT_A_TEMPLATE = { recurring: null } as const;

/**
 * Matches real income/expenses. The receiving leg of a transfer is stored as
 * `income`, but moving money between own accounts is not earning it.
 */
export const REAL_CASHFLOW = { ...NOT_A_TEMPLATE, transferToAccountId: null } as const;

/** Upper bound on `limit` to protect against abusive list requests. */
export const MAX_PAGE_SIZE = 200;

export interface TransactionFilters {
  from?: Date;
  to?: Date;
  categoryId?: string;
  accountId?: string;
  type?: string;
  search?: string;
  tags?: string[];
  /** Only real income and expenses that still have no category. */
  uncategorized?: boolean;
  page?: number;
  limit?: number;
}

export interface CreateTransactionDTO {
  userId: string;
  accountId: string;
  type: TransactionType;
  amount: number;
  currency: string;
  date: Date;
  description: string;
  categoryId?: string;
  tags?: string[];
  transferToAccountId?: string;
  exchangeRate?: number;
  transferGroupId?: mongoose.Types.ObjectId;
  attachments?: string[];
  source?: TransactionSource;
  externalId?: string;
  skipsBalance?: boolean;
}

export interface UpdateTransactionDTO {
  amount?: number;
  currency?: string;
  date?: Date;
  description?: string;
  categoryId?: string;
  tags?: string[];
  attachments?: string[];
}

export interface CategorySpending {
  categoryId: string;
  total: number;
}

export interface CashflowData {
  month: string;
  income: number;
  expenses: number;
}

/** Cents of a search that is an amount ("24,80", "1.200 €"); null when it is any other text. */
function parseAmount(search: string): number | null {
  const text = search.replace(/[\s€$+−-]/g, '');
  const isGrouped = /^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(text);
  const plain = (isGrouped ? text.replaceAll('.', '') : text).replace(',', '.');
  return /^\d{1,10}(\.\d{1,2})?$/.test(plain) ? Math.round(Number(plain) * 100) : null;
}

export async function findMany(
  userId: string,
  filters: TransactionFilters,
): Promise<{ data: ITransaction[]; total: number }> {
  const query: mongoose.FilterQuery<ITransaction> = {
    userId: new mongoose.Types.ObjectId(userId),
    ...NOT_A_TEMPLATE,
  };

  if (filters.from !== undefined || filters.to !== undefined) {
    query['date'] = {};
    if (filters.from !== undefined) query['date']['$gte'] = filters.from;
    if (filters.to !== undefined) query['date']['$lte'] = filters.to;
  }

  if (filters.categoryId !== undefined) {
    query['categoryId'] = new mongoose.Types.ObjectId(filters.categoryId);
  }

  if (filters.accountId !== undefined) {
    query['accountId'] = new mongoose.Types.ObjectId(filters.accountId);
  }

  if (filters.type !== undefined) {
    query['type'] = filters.type;
  }

  if (filters.search !== undefined && filters.search.trim() !== '') {
    // Escape regex meta-characters — the user input is treated literally so
    // a malicious `.*` or a catastrophic-backtracking pattern cannot slip in.
    const description = { $regex: escapeRegex(filters.search.trim()), $options: 'i' };
    const amount = parseAmount(filters.search);
    if (amount === null) query['description'] = description;
    else query['$or'] = [{ description }, { amount }];
  }

  if (filters.tags !== undefined && filters.tags.length > 0) {
    query['tags'] = { $in: filters.tags };
  }

  if (filters.uncategorized === true) {
    Object.assign(query, REAL_CASHFLOW, { categoryId: null });
    query['type'] ??= { $in: ['income', 'expense'] };
  }

  const page = Math.max(1, filters.page ?? 1);
  const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, filters.limit ?? 50));
  const skip = (page - 1) * limit;

  const [data, total] = await Promise.all([
    TransactionModel.find(query)
      // Many movements share a date: without the id, pages could repeat or skip some
      .sort({ date: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean<ITransaction[]>()
      .exec(),
    TransactionModel.countDocuments(query).exec(),
  ]);

  return { data, total };
}

export async function findById(id: string, userId: string): Promise<ITransaction | null> {
  return TransactionModel.findOne({
    _id: new mongoose.Types.ObjectId(id),
    userId: new mongoose.Types.ObjectId(userId),
  })
    .lean<ITransaction>()
    .exec();
}

function toDocument(data: CreateTransactionDTO): Record<string, unknown> {
  const optionalId = (id?: string): mongoose.Types.ObjectId | undefined =>
    id !== undefined ? new mongoose.Types.ObjectId(id) : undefined;

  return {
    userId: new mongoose.Types.ObjectId(data.userId),
    accountId: new mongoose.Types.ObjectId(data.accountId),
    type: data.type,
    amount: data.amount,
    currency: data.currency,
    date: data.date,
    description: data.description,
    categoryId: optionalId(data.categoryId),
    tags: data.tags ?? [],
    transferToAccountId: optionalId(data.transferToAccountId),
    exchangeRate: data.exchangeRate,
    transferGroupId: data.transferGroupId,
    attachments: data.attachments ?? [],
    source: data.source ?? 'manual',
    externalId: data.externalId,
    skipsBalance: data.skipsBalance,
  };
}

export async function create(
  data: CreateTransactionDTO,
  session?: mongoose.ClientSession,
): Promise<ITransaction> {
  return new TransactionModel(toDocument(data)).save(session !== undefined ? { session } : {});
}

export async function createMany(
  data: CreateTransactionDTO[],
  session?: mongoose.ClientSession,
): Promise<void> {
  await TransactionModel.insertMany(data.map(toDocument), session !== undefined ? { session } : {});
}

export async function update(
  id: string,
  userId: string,
  data: Partial<UpdateTransactionDTO>,
  session?: mongoose.ClientSession,
): Promise<ITransaction | null> {
  const updatePayload: Record<string, unknown> = {};

  if (data.amount !== undefined) updatePayload['amount'] = data.amount;
  if (data.currency !== undefined) updatePayload['currency'] = data.currency;
  if (data.date !== undefined) updatePayload['date'] = data.date;
  if (data.description !== undefined) updatePayload['description'] = data.description;
  if (data.categoryId !== undefined) {
    updatePayload['categoryId'] = new mongoose.Types.ObjectId(data.categoryId);
  }
  if (data.tags !== undefined) updatePayload['tags'] = data.tags;
  if (data.attachments !== undefined) updatePayload['attachments'] = data.attachments;

  return TransactionModel.findOneAndUpdate(
    {
      _id: new mongoose.Types.ObjectId(id),
      userId: new mongoose.Types.ObjectId(userId),
    },
    { $set: updatePayload },
    { new: true, runValidators: true, ...(session !== undefined ? { session } : {}) },
  ).exec();
}

/** The other half of a transfer, or null for anything that is not a paired transfer. */
export async function findTransferCounterpart(tx: ITransaction): Promise<ITransaction | null> {
  if (tx.transferGroupId === undefined) return null;
  return TransactionModel.findOne({
    userId: tx.userId,
    transferGroupId: tx.transferGroupId,
    _id: { $ne: tx._id },
  })
    .lean<ITransaction>()
    .exec();
}

export async function hardDelete(
  id: string,
  userId: string,
  session?: mongoose.ClientSession,
): Promise<boolean> {
  const result = await TransactionModel.findOneAndDelete(
    {
      _id: new mongoose.Types.ObjectId(id),
      userId: new mongoose.Types.ObjectId(userId),
    },
    session !== undefined ? { session } : {},
  ).exec();
  return result !== null;
}

export async function getSpendingByCategory(
  userId: string,
  from: Date,
  to: Date,
  includeUncategorized = false,
): Promise<CategorySpending[]> {
  const pipeline = [
    {
      $match: {
        userId: new mongoose.Types.ObjectId(userId),
        type: 'expense',
        date: { $gte: from, $lte: to },
        ...(!includeUncategorized && { categoryId: { $exists: true, $ne: null } }),
        ...NOT_A_TEMPLATE,
      },
    },
    {
      $group: {
        _id: { $ifNull: ['$categoryId', ''] },
        total: { $sum: '$amount' },
      },
    },
    {
      $project: {
        _id: 0,
        categoryId: { $toString: '$_id' },
        total: 1,
      },
    },
  ];

  return TransactionModel.aggregate<CategorySpending>(pipeline).exec();
}

export interface CreateRecurringTemplateDTO {
  userId: string;
  accountId: string;
  type: TransactionType;
  amount: number;
  currency: string;
  description: string;
  categoryId?: string;
  tags?: string[];
  frequency: RecurringFrequency;
  interval: number;
  nextDate: Date;
  endDate?: Date;
}

export async function createRecurringTemplate(
  data: CreateRecurringTemplateDTO,
): Promise<ITransaction> {
  const tx = new TransactionModel({
    userId: new mongoose.Types.ObjectId(data.userId),
    accountId: new mongoose.Types.ObjectId(data.accountId),
    type: data.type,
    amount: data.amount,
    currency: data.currency,
    date: data.nextDate,
    description: data.description,
    categoryId:
      data.categoryId !== undefined ? new mongoose.Types.ObjectId(data.categoryId) : undefined,
    tags: data.tags ?? [],
    source: 'manual',
    recurring: {
      frequency: data.frequency,
      interval: data.interval,
      nextDate: data.nextDate,
      endDate: data.endDate,
    },
  });
  return tx.save();
}

export async function findDistinctTags(userId: string): Promise<string[]> {
  const result = await TransactionModel.distinct('tags', {
    userId: new mongoose.Types.ObjectId(userId),
    tags: { $exists: true, $ne: [] },
  });
  return (result as unknown[])
    .filter((t): t is string => typeof t === 'string' && t.length > 0)
    .sort();
}

export async function findRecurring(userId: string): Promise<ITransaction[]> {
  return TransactionModel.find({
    userId: new mongoose.Types.ObjectId(userId),
    recurring: { $exists: true, $ne: null },
  })
    .sort({ 'recurring.nextDate': 1 })
    .lean<ITransaction[]>()
    .exec();
}

/** Deletes the template. Movements it already generated are kept. */
export async function removeRecurring(id: string, userId: string): Promise<boolean> {
  const result = await TransactionModel.findOneAndDelete({
    _id: new mongoose.Types.ObjectId(id),
    userId: new mongoose.Types.ObjectId(userId),
    recurring: { $exists: true },
  }).exec();
  return result !== null;
}

export async function updateRecurring(
  id: string,
  userId: string,
  data: {
    frequency?: RecurringFrequency;
    interval?: number;
    nextDate?: Date;
    endDate?: Date;
  },
): Promise<ITransaction | null> {
  const updatePayload: Record<string, unknown> = {};

  if (data.frequency !== undefined) updatePayload['recurring.frequency'] = data.frequency;
  if (data.interval !== undefined) updatePayload['recurring.interval'] = data.interval;
  if (data.nextDate !== undefined) {
    updatePayload['recurring.nextDate'] = data.nextDate;
    // `date` keeps the day of month the schedule is anchored to
    updatePayload['date'] = data.nextDate;
  }
  if (data.endDate !== undefined) updatePayload['recurring.endDate'] = data.endDate;

  return TransactionModel.findOneAndUpdate(
    {
      _id: new mongoose.Types.ObjectId(id),
      userId: new mongoose.Types.ObjectId(userId),
      recurring: { $exists: true },
    },
    { $set: updatePayload },
    { new: true, runValidators: true },
  ).exec();
}

export async function getCashflow(userId: string, months: number): Promise<CashflowData[]> {
  const from = new Date();
  from.setMonth(from.getMonth() - months + 1);
  from.setDate(1);
  from.setHours(0, 0, 0, 0);

  const pipeline = [
    {
      $match: {
        userId: new mongoose.Types.ObjectId(userId),
        type: { $in: ['income', 'expense'] },
        date: { $gte: from },
        ...REAL_CASHFLOW,
      },
    },
    {
      $group: {
        _id: {
          year: { $year: '$date' },
          month: { $month: '$date' },
          type: '$type',
        },
        total: { $sum: '$amount' },
      },
    },
    {
      $group: {
        _id: { year: '$_id.year', month: '$_id.month' },
        entries: {
          $push: { type: '$_id.type', total: '$total' },
        },
      },
    },
    {
      $sort: { '_id.year': 1 as const, '_id.month': 1 as const },
    },
  ];

  const results = await TransactionModel.aggregate<{
    _id: { year: number; month: number };
    entries: Array<{ type: string; total: number }>;
  }>(pipeline).exec();

  return results.map((r) => {
    const income = r.entries.find((e) => e.type === 'income')?.total ?? 0;
    const expenses = r.entries.find((e) => e.type === 'expense')?.total ?? 0;
    const month = `${r._id.year}-${String(r._id.month).padStart(2, '0')}`;
    return { month, income, expenses };
  });
}
