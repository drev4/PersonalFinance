import { addMonths, startOfMonth } from 'date-fns';
import type { Goal } from '../types/api';
import { toLocalDay } from './days';
import { monthlyGoalAmount } from './monthPlan';

/** Nearest deadline first; goals without one at the end. */
export function sortByDeadline(goals: Goal[]): Goal[] {
  return [...goals].sort((a, b) => (a.deadline ?? '9999').localeCompare(b.deadline ?? '9999'));
}

export interface FreedAmount {
  first: Goal;
  /** What stops being set aside each month once `first` is complete */
  amount: number;
  next: Goal;
  /** When `next` would be complete with that money */
  nextEnd: Date;
}

/** What happens if the money of the first goal to finish goes to the following one. */
export function getFreedAmount(goals: Goal[], now: Date): FreedAmount | null {
  const [first, next] = sortByDeadline(goals).filter((goal) => monthlyGoalAmount(goal, now) > 0);
  if (!first?.deadline || !next?.deadline) return null;

  const firstEnd = startOfMonth(toLocalDay(first.deadline));
  const today = startOfMonth(now);
  const months =
    (firstEnd.getFullYear() - today.getFullYear()) * 12 + firstEnd.getMonth() - today.getMonth();
  const amount = monthlyGoalAmount(first, now);
  const own = monthlyGoalAmount(next, now);
  const left = next.targetAmount - next.currentAmount - own * Math.max(1, months);
  if (left <= 0) return null;

  const nextEnd = addMonths(firstEnd, Math.ceil(left / (own + amount)));
  return nextEnd < startOfMonth(toLocalDay(next.deadline))
    ? { first, amount, next, nextEnd }
    : null;
}
