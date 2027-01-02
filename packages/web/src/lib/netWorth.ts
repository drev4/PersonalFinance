import { differenceInCalendarDays, format } from 'date-fns';
import { es } from 'date-fns/locale';
import type { Account, Debt, HoldingWithValue, NetWorthPoint } from '../types/api';
import { isLiabilityType } from './formatters';

/** Converts cents to the user's currency; null when there is no exchange rate. */
export type ToBase = (cents: number, currency: string) => number | null;

interface RowBase {
  id: string;
  /** In the user's currency; null when it cannot be converted */
  base: number | null;
  /** In its own currency */
  amount: number;
  currency: string;
}

export type NetWorthRow = RowBase &
  (
    | {
        kind: 'account';
        account: Account;
        holdings: HoldingWithValue[];
        /** The API leaves out of the total the accounts unticked by the user and type "other" */
        isCounted: boolean;
      }
    | { kind: 'debt'; debt: Debt }
    /** Holdings of archived accounts still add up, but have no account to show them in */
    | { kind: 'orphans' }
  );

/** What the user has and what they owe, largest first: the same things the API adds up. */
export function getNetWorthRows(
  accounts: Account[],
  holdings: HoldingWithValue[],
  debts: Debt[],
  baseCurrency: string,
  toBase: ToBase,
): { assets: NetWorthRow[]; liabilities: NetWorthRow[] } {
  const rows = accounts.map((account): NetWorthRow & { kind: 'account' } => ({
    kind: 'account',
    id: account._id,
    account,
    holdings: holdings.filter((h) => h.accountId === account._id),
    isCounted: account.includedInNetWorth && account.type !== 'other',
    amount: account.currentBalance,
    currency: account.currency,
    base: toBase(account.currentBalance, account.currency),
  }));
  const debtRows = debts
    .filter((debt) => debt.isActive && !debt.isPaidOff)
    .map(
      (debt): NetWorthRow => ({
        kind: 'debt',
        id: debt._id,
        debt,
        amount: debt.currentBalance,
        currency: debt.currency,
        base: toBase(debt.currentBalance, debt.currency),
      }),
    );
  const orphans = holdings
    .filter((h) => !accounts.some((a) => a._id === h.accountId))
    .reduce((sum, h) => sum + (toBase(h.currentValue, h.currency) ?? 0), 0);

  const byAmount = (a: NetWorthRow, b: NetWorthRow): number =>
    (b.base ?? b.amount) - (a.base ?? a.amount);
  return {
    assets: [
      ...rows.filter((row) => !isLiabilityType(row.account.type)),
      ...(orphans > 0
        ? [
            {
              kind: 'orphans' as const,
              id: 'orphans',
              amount: orphans,
              currency: baseCurrency,
              base: orphans,
            },
          ]
        : []),
    ].sort(byAmount),
    liabilities: [...rows.filter((row) => isLiabilityType(row.account.type)), ...debtRows].sort(
      byAmount,
    ),
  };
}

export interface TrendPoint {
  date: Date;
  total: number;
}

/** The daily snapshots and today's total; empty when there is no earlier day to compare with. */
export function getTrend(history: NetWorthPoint[], total: number, now: Date): TrendPoint[] {
  const today = format(now, 'yyyy-MM-dd');
  const past = history
    .filter((point) => point.date.slice(0, 10) < today)
    .map((point) => ({
      date: new Date(`${point.date.slice(0, 10)}T12:00:00`),
      total: point.total,
    }));
  return past.length > 0 ? [...past, { date: now, total }] : [];
}

const COUNT = ['', 'un', 'dos', 'tres', 'cuatro', 'cinco', 'seis'];
const DAYS_PER_MONTH = 30.44;

/** "hace seis meses", or the date when the history does not start a whole number of months ago. */
export function getSince(start: Date, now: Date): string {
  const days = differenceInCalendarDays(now, start);
  const months = Math.round(days / DAYS_PER_MONTH);
  const count = COUNT[months];
  if (count && Math.abs(days - months * DAYS_PER_MONTH) <= 4) {
    return `hace ${count} ${months === 1 ? 'mes' : 'meses'}`;
  }
  return format(start, "'el' d 'de' MMMM", { locale: es });
}
