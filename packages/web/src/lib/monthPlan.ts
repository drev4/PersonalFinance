import { format } from 'date-fns';
import type { RecurringTransaction } from '../api/recurring.api';
import type { CashflowMonth, Goal, Transaction } from '../types/api';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface PendingPayment {
  id: string;
  template: RecurringTransaction;
  /** yyyy-MM-dd */
  date: string;
  amount: number;
}

/** Where this month's income goes. All amounts in cents; income = fixed + goals + spent + free. */
export interface MonthPlan {
  income: number;
  /** Recurring expenses of the month, paid or not */
  fixed: number;
  /** What the goals with a deadline need this month */
  goals: number;
  /** Every other expense */
  spent: number;
  /** Negative once the month is overspent */
  free: number;
  /** Today included */
  daysLeft: number;
  /** Recurring expenses still to be charged this month, soonest first */
  pending: PendingPayment[];
}

interface MonthPlanInput {
  now: Date;
  cashflow: CashflowMonth[];
  recurring: RecurringTransaction[];
  /** This month's movements */
  transactions: Transaction[];
  goals: Goal[];
}

/** Dates are stored as midnight UTC, so the calendar day is the text, not the local time. */
function dayOf(iso: string): string {
  return iso.slice(0, 10);
}

/** Days of `month` (yyyy-MM) on which the template is still due. */
function pendingDays({ recurring }: RecurringTransaction, month: string): string[] {
  const end = recurring.endDate && dayOf(recurring.endDate);
  const isDue = (day: string): boolean => day.startsWith(month) && (!end || day <= end);
  const next = dayOf(recurring.nextDate);

  // Monthly and yearly payments happen once in a month at most
  const stepDays = { daily: 1, weekly: 7, monthly: 0, yearly: 0 }[recurring.frequency];
  if (stepDays === 0) return isDue(next) ? [next] : [];

  const days: string[] = [];
  let time = Date.parse(next);
  for (let day = next; day.slice(0, 7) <= month; ) {
    if (isDue(day)) days.push(day);
    time += stepDays * recurring.interval * DAY_MS;
    day = new Date(time).toISOString().slice(0, 10);
  }
  return days;
}

/** What has to be set aside each month to reach the goal on time. */
export function monthlyGoalAmount(goal: Goal, now: Date): number {
  if (!goal.isActive || goal.isCompleted || !goal.deadline) return 0;
  const deadline = dayOf(goal.deadline);
  if (deadline < format(now, 'yyyy-MM-dd')) return 0;

  const [year = 0, month = 0] = deadline.split('-').map(Number);
  const months = Math.max(1, (year - now.getFullYear()) * 12 + month - 1 - now.getMonth());
  return Math.ceil(Math.max(0, goal.targetAmount - goal.currentAmount) / months);
}

export function getMonthPlan(input: MonthPlanInput): MonthPlan {
  const { now, cashflow, recurring, transactions, goals } = input;
  const month = format(now, 'yyyy-MM');
  // The API only returns the months that have movements
  const actual = cashflow.find((m) => m.month === month) ?? { income: 0, expenses: 0 };

  const pending: PendingPayment[] = [];
  let pendingIncome = 0;
  for (const template of recurring) {
    for (const date of pendingDays(template, month)) {
      if (template.type === 'income') pendingIncome += template.amount;
      else if (template.type === 'expense') {
        pending.push({ id: `${template._id}-${date}`, template, date, amount: template.amount });
      }
    }
  }
  pending.sort((a, b) => a.date.localeCompare(b.date));

  // Charged payments keep no link to their template, but copy its account, text and amount
  const keyOf = (tx: Transaction): string => `${tx.accountId}|${tx.amount}|${tx.description}`;
  const templateKeys = new Set(recurring.filter((t) => t.type === 'expense').map(keyOf));
  const paid = transactions
    .filter((tx) => tx.type === 'expense' && templateKeys.has(keyOf(tx)))
    .reduce((sum, tx) => sum + tx.amount, 0);

  const income = actual.income + pendingIncome;
  const fixed = paid + pending.reduce((sum, p) => sum + p.amount, 0);
  const goalsAmount = goals.reduce((sum, goal) => sum + monthlyGoalAmount(goal, now), 0);
  const spent = Math.max(0, actual.expenses - paid);
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();

  return {
    income,
    fixed,
    goals: goalsAmount,
    spent,
    free: income - fixed - goalsAmount - spent,
    daysLeft: lastDay - now.getDate() + 1,
    pending,
  };
}
