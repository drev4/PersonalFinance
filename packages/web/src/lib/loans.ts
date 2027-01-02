import type { AmortizationRow } from '../types/api';

/** Longest payoff worth showing: 100 years */
const MAX_MONTHS = 1200;

function monthlyRate(annualRate: number): number {
  return annualRate / 12 / 100;
}

/** Constant payment that settles the loan in `months`. Same formula and rounding as the API. */
export function getMonthlyPayment(principal: number, annualRate: number, months: number): number {
  if (principal <= 0 || months <= 0) return 0;
  if (annualRate === 0) return Math.round(principal / months);
  const rate = monthlyRate(annualRate);
  const factor = Math.pow(1 + rate, months);
  return Math.round((principal * rate * factor) / (factor - 1));
}

interface AmortizeInput {
  balance: number;
  annualRate: number;
  payment: number;
  /** The month that settles whatever rounding left over */
  months?: number;
}

/** Month by month until the balance is zero; null when the payment does not cover the interest. */
export function amortize({
  balance: start,
  annualRate,
  payment,
  months,
}: AmortizeInput): AmortizationRow[] | null {
  const rate = monthlyRate(annualRate);
  const rows: AmortizationRow[] = [];
  let balance = start;
  while (balance > 0) {
    const month = rows.length + 1;
    const interest = Math.round(balance * rate);
    const isLast = month === months || payment >= balance + interest;
    if (!isLast && (payment <= interest || month > MAX_MONTHS)) return null;
    const principal = isLast ? balance : payment - interest;
    balance -= principal;
    rows.push({ month, payment: principal + interest, interest, principal, balance });
  }
  return rows;
}

export function sumInterest(rows: AmortizationRow[]): number {
  return rows.reduce((sum, row) => sum + row.interest, 0);
}
