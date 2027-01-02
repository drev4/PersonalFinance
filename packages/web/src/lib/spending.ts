import { format, startOfMonth, startOfYear, subMonths, subYears } from 'date-fns';
import { es } from 'date-fns/locale';
import type { CashflowMonth, CategorySpendingItem } from '../types/api';
import { formatMoney } from './formatters';
import type { Period } from './period';

export type SpendingView = 'month' | 'year';

export interface Comparison {
  current: Period;
  /** The previous month or year, up to the same day */
  previous: Period;
  /** "enero", "2027" */
  currentName: string;
  previousName: string;
}

const iso = (date: Date): string => format(date, 'yyyy-MM-dd');

export function getComparison(view: SpendingView, now: Date): Comparison {
  const isMonth = view === 'month';
  const startOf = isMonth ? startOfMonth : startOfYear;
  // Clamped by date-fns: 31 March is compared with 28 February
  const before = isMonth ? subMonths(now, 1) : subYears(now, 1);
  const name = (date: Date): string => format(date, isMonth ? 'MMMM' : 'yyyy', { locale: es });
  return {
    current: { from: iso(startOf(now)), to: iso(now) },
    previous: { from: iso(startOf(before)), to: iso(before) },
    currentName: name(now),
    previousName: name(before),
  };
}

/** "13 € menos", "38 € más" or undefined when it is about the same. */
function describeChange(change: number, currency: string): string | undefined {
  if (Math.abs(change) < 100) return undefined;
  const amount = formatMoney(Math.abs(change), currency, { decimals: 'never' });
  return `${amount} ${change < 0 ? 'menos' : 'más'}`;
}

export function getHeadline(
  spent: number,
  before: number,
  { currentName, previousName }: Comparison,
  currency: string,
): string {
  if (spent === 0) return `Aún no has gastado nada en ${currentName}.`;
  const start = `Llevas gastados ${formatMoney(spent, currency)} en ${currentName}`;
  if (before === 0) return `${start}.`;
  const change = describeChange(spent - before, currency);
  return change
    ? `${start}, ${change} que en ${previousName} a estas alturas.`
    : `${start}, lo mismo que en ${previousName} a estas alturas.`;
}

export interface CategoryComparison extends CategorySpendingItem {
  /** Undefined when there is nothing to compare with */
  detail?: string;
  /** Clearly more than in the previous period */
  isHigher: boolean;
}

const NOTABLE_RATIO = 0.1;
const NOTABLE_CENTS = 1000;

export function compareCategories(
  current: CategorySpendingItem[],
  previous: CategorySpendingItem[],
  previousName: string,
  currency: string,
): CategoryComparison[] {
  const before = new Map(previous.map((item) => [item.categoryId, item.total]));
  return current.map((item) => {
    const past = before.get(item.categoryId) ?? 0;
    const change = item.total - past;
    const text = describeChange(change, currency);
    return {
      ...item,
      detail:
        previous.length === 0
          ? undefined
          : past === 0
            ? `Nada en ${previousName} a estas alturas`
            : text
              ? `${text} que en ${previousName}`
              : `Igual que en ${previousName}`,
      isHigher: past > 0 && change >= Math.max(NOTABLE_CENTS, past * NOTABLE_RATIO),
    };
  });
}

/** What was left of each finished month, from the first one with movements. */
export function getSavedByMonth(
  cashflow: CashflowMonth[],
  now: Date,
  count: number,
): { month: string; saved: number }[] {
  const months = Array.from({ length: count }, (_, i) =>
    format(subMonths(startOfMonth(now), count - i), 'yyyy-MM'),
  );
  const first = months.findIndex((month) => cashflow.some((m) => m.month === month));
  if (first === -1) return [];
  return months.slice(first).map((month) => {
    const found = cashflow.find((m) => m.month === month);
    return { month, saved: found ? found.income - found.expenses : 0 };
  });
}
