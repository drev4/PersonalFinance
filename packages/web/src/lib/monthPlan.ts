import { addDays, addMonths, addWeeks, addYears, format } from 'date-fns';
import type { RecurringTransaction } from '../api/recurring.api';
import type { CashflowMonth, Goal, Transaction } from '../types/api';
import { toLocalDay } from './days';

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

/** Days of `month` (yyyy-MM) on which the template is still due, future months included. */
export function paymentDays({ recurring }: RecurringTransaction, month: string): string[] {
  const end = recurring.endDate && dayOf(recurring.endDate);
  const next = dayOf(recurring.nextDate);
  const start = toLocalDay(next);
  const interval = Math.max(1, recurring.interval);
  // Always counted from the next date, so the 31st does not drift to the 28th
  const add = { daily: addDays, weekly: addWeeks, monthly: addMonths, yearly: addYears }[
    recurring.frequency
  ];

  const days: string[] = [];
  for (let n = 0, day = next; day.slice(0, 7) <= month && (!end || day <= end); ) {
    if (day.startsWith(month)) days.push(day);
    n += 1;
    day = format(add(start, n * interval), 'yyyy-MM-dd');
  }
  return days;
}

export interface PaidPayment {
  transaction: Transaction;
  template: RecurringTransaction;
}

/** The fixed payments of a month: what is still to be charged and what already was, by date. */
export function getMonthPayments(
  month: string,
  recurring: RecurringTransaction[],
  transactions: Transaction[],
): { pending: PendingPayment[]; paid: PaidPayment[] } {
  const templates = recurring.filter((t) => t.type === 'expense');
  const pending = templates
    .flatMap((template) =>
      paymentDays(template, month).map((date) => ({
        id: `${template._id}-${date}`,
        template,
        date,
        amount: template.amount,
      })),
    )
    .sort((a, b) => a.date.localeCompare(b.date));

  // Charged payments keep no link to their template, but copy its account, text and amount
  const keyOf = (tx: Transaction): string => `${tx.accountId}|${tx.amount}|${tx.description}`;
  const byKey = new Map(templates.map((t) => [keyOf(t), t]));
  const paid = transactions
    .flatMap((transaction) => {
      const template = transaction.type === 'expense' ? byKey.get(keyOf(transaction)) : undefined;
      return template ? [{ transaction, template }] : [];
    })
    .sort((a, b) => (a.transaction.date ?? '').localeCompare(b.transaction.date ?? ''));

  return { pending, paid };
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

  const { pending, paid: paidPayments } = getMonthPayments(month, recurring, transactions);
  const paid = paidPayments.reduce((sum, p) => sum + p.transaction.amount, 0);
  const pendingIncome = recurring
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + t.amount * paymentDays(t, month).length, 0);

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
