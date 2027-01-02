import { addMonths, startOfMonth } from 'date-fns';
import type { AmortizationRow, Debt } from '../types/api';
import { toLocalDay } from './days';
import { amortize, sumInterest } from './loans';

export interface Payoff {
  rows: AmortizationRow[];
  interest: number;
  /** First day of the month of the last payment */
  end: Date;
}

/** When the debt ends paying `extra` cents more a month; null if it never does. */
export function getPayoff(debt: Debt, now: Date, extra = 0): Payoff | null {
  const rows = amortize({
    balance: debt.currentBalance,
    annualRate: debt.interestRate,
    payment: debt.minimumPayment + extra,
  });
  if (!rows) return null;
  const next = debt.nextPaymentDate ? toLocalDay(debt.nextPaymentDate) : null;
  const first = startOfMonth(next && next >= startOfMonth(now) ? next : addMonths(now, 1));
  return { rows, interest: sumInterest(rows), end: addMonths(first, Math.max(0, rows.length - 1)) };
}

/** Paying extra on the dearest debt saves the most; the order the page uses. */
export function sortByInterest(debts: Debt[]): Debt[] {
  return [...debts].sort(
    (a, b) => b.interestRate - a.interestRate || b.currentBalance - a.currentBalance,
  );
}
