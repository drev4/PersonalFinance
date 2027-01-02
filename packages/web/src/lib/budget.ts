import { differenceInCalendarDays } from 'date-fns';
import type { Budget, BudgetItemProgress } from '../types/api';
import { toLocalDay } from './days';

/** Transfers are suggested in round steps of 5 € */
const STEP = 500;
/** Same threshold as the API's budget alerts */
const WARN_PERCENT = 80;

export interface BudgetWarning {
  /** The category that will not last until the end of the period */
  item: BudgetItemProgress;
  isExceeded: boolean;
  /** Today included */
  daysLeft: number;
  /** Where the money could come from, with what can be moved at most and what we suggest */
  transfer?: { from: BudgetItemProgress; suggested: number; max: number };
}

export function isRunningOut(item: BudgetItemProgress): boolean {
  return item.percentageUsed >= WARN_PERCENT;
}

/** The most used category that goes faster than the period, and another one with room to help. */
export function getBudgetWarning(
  budget: Budget,
  items: BudgetItemProgress[],
  period: { start: string; end: string },
  now: Date,
): BudgetWarning | null {
  const start = toLocalDay(period.start);
  const total = differenceInCalendarDays(toLocalDay(period.end), start) + 1;
  const elapsed = Math.min(total, Math.max(1, differenceInCalendarDays(now, start) + 1));
  const projected = (item: BudgetItemProgress): number => (item.spent / elapsed) * total;

  const item = items
    .filter((i) => isRunningOut(i) && (i.remaining < 0 || projected(i) > i.budgeted))
    .sort((a, b) => b.percentageUsed - a.percentageUsed)[0];
  if (!item) return null;

  const spare = (i: BudgetItemProgress): number => i.budgeted - projected(i);
  const from = items
    .filter((i) => i.categoryId !== item.categoryId)
    .sort((a, b) => spare(b) - spare(a))[0];
  const warning = { item, isExceeded: item.remaining < 0, daysLeft: total - elapsed + 1 };
  if (!from) return warning;

  // Each category must keep some budget: the API rejects amounts of zero
  const base = budget.items.find((i) => i.categoryId === from.categoryId)?.amount ?? 0;
  const max = Math.min(from.remaining, base - 100);
  const needed = projected(item) - item.budgeted;
  const suggested =
    Math.floor(Math.min(needed, spare(from), from.remaining / 2, max) / STEP) * STEP;
  return suggested > 0 ? { ...warning, transfer: { from, suggested, max } } : warning;
}

/** The budget's items after moving `amount` cents between two of them. */
export function moveBudget(
  items: Budget['items'],
  fromId: string,
  toId: string,
  amount: number,
): Budget['items'] {
  return items.map((item) => ({
    categoryId: item.categoryId,
    amount:
      item.amount + (item.categoryId === toId ? amount : item.categoryId === fromId ? -amount : 0),
  }));
}
