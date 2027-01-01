import mongoose from 'mongoose';
import cron from 'node-cron';
import { pino } from 'pino';
import { invalidateNetWorthCache } from '../modules/dashboard/dashboard.service.js';
import {
  TransactionModel,
  type ITransaction,
  type RecurringFrequency,
} from '../modules/transactions/transaction.model.js';
import { recordTransaction } from '../modules/transactions/transaction.service.js';

const logger = pino({ name: 'job.recurringTransactions' });

/** Safety net against runaway catch-up (e.g. a daily template left years behind). */
const MAX_OCCURRENCES_PER_RUN = 400;

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

/**
 * Returns the occurrence after `base`. Months without the anchor day use their
 * last one: a template anchored to the 31st goes Jan 31 → Feb 28 → Mar 31.
 */
export function advanceDate(
  base: Date,
  frequency: RecurringFrequency,
  interval: number,
  anchorDay: number = base.getUTCDate(),
): Date {
  const next = new Date(base);

  if (frequency === 'daily' || frequency === 'weekly') {
    next.setUTCDate(next.getUTCDate() + interval * (frequency === 'weekly' ? 7 : 1));
    return next;
  }

  const months = frequency === 'yearly' ? interval * 12 : interval;
  next.setUTCDate(1); // avoid overflowing into the following month
  next.setUTCMonth(next.getUTCMonth() + months);
  next.setUTCDate(Math.min(anchorDay, daysInMonth(next.getUTCFullYear(), next.getUTCMonth())));
  return next;
}

/** The template's `date` holds its first occurrence, hence the original day of month. */
function anchorDayOf(template: ITransaction, nextDate: Date): number {
  const day = nextDate.getUTCDate();
  const wasClamped = day === daysInMonth(nextDate.getUTCFullYear(), nextDate.getUTCMonth());
  return wasClamped ? Math.max(day, template.date.getUTCDate()) : day;
}

// ---------------------------------------------------------------------------
// Core processor
// ---------------------------------------------------------------------------

/** Generates every occurrence of a template due up to `today`. Returns how many. */
async function processTemplate(template: ITransaction, today: Date): Promise<number> {
  if (template.recurring === undefined) return 0;

  const { frequency, interval, endDate } = template.recurring;
  const isOver = (date: Date): boolean => endDate !== undefined && date > endDate;
  let nextDate = template.recurring.nextDate;
  const anchorDay = anchorDayOf(template, nextDate);
  let created = 0;

  while (nextDate <= today && !isOver(nextDate) && created < MAX_OCCURRENCES_PER_RUN) {
    const dueDate = nextDate;
    const followingDate = advanceDate(dueDate, frequency, interval, anchorDay);

    // One transaction per occurrence: the movement, the balance and the schedule
    // advance together, so a crash can neither skip nor duplicate it.
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        await recordTransaction(
          {
            userId: template.userId.toHexString(),
            accountId: template.accountId.toHexString(),
            type: template.type,
            amount: template.amount,
            currency: template.currency,
            date: dueDate,
            description: template.description,
            categoryId: template.categoryId?.toHexString(),
            tags: template.tags,
            attachments: template.attachments ?? [],
            source: template.source,
          },
          session,
        );
        await TransactionModel.updateOne(
          { _id: template._id },
          { $set: { 'recurring.nextDate': followingDate } },
          { session },
        ).exec();
      });
    } finally {
      await session.endSession();
    }

    nextDate = followingDate;
    created++;
  }

  // The schedule has finished: the template has nothing left to generate
  if (isOver(nextDate)) {
    await TransactionModel.deleteOne({ _id: template._id }).exec();
  }

  return created;
}

export async function processRecurringTransactions(now: Date = new Date()): Promise<{
  created: number;
  errors: number;
}> {
  // Normalize to midnight UTC so we catch anything due today
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  const templates = await TransactionModel.find({
    'recurring.nextDate': { $lte: today },
  }).exec();

  let created = 0;
  let errors = 0;

  for (const template of templates) {
    try {
      const count = await processTemplate(template, today);
      created += count;
      if (count > 0) await invalidateNetWorthCache(template.userId.toHexString());
    } catch (err) {
      errors++;
      logger.error(
        { err, templateId: template._id.toHexString() },
        'Failed to process recurring transaction',
      );
    }
  }

  return { created, errors };
}

// ---------------------------------------------------------------------------
// Scheduler
// ---------------------------------------------------------------------------

/**
 * Schedules the daily recurring-transactions processing job.
 * Runs every day at 00:10 UTC.
 */
export function scheduleRecurringTransactionsJob(): void {
  cron.schedule(
    '10 0 * * *',
    async () => {
      logger.info('Starting recurring transactions job');
      try {
        const result = await processRecurringTransactions();
        logger.info(result, 'Recurring transactions job completed');
      } catch (err) {
        logger.error({ err }, 'Fatal error in recurring transactions job');
      }
    },
    { timezone: 'UTC' },
  );

  logger.info('Recurring transactions job scheduled (10 0 * * * UTC)');
}
