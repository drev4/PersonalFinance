import { format, subDays } from 'date-fns';
import { es } from 'date-fns/locale';
import type { Transaction } from '../types/api';
import { getSignedAmount } from './formatters';

export function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Dates are stored as midnight UTC: read the calendar day, not the instant. */
export function toLocalDay(iso: string): Date {
  return new Date(`${iso.slice(0, 10)}T12:00:00`);
}

/** "Hoy", "Ayer" or the date; `weekday` also names the day of the week. */
export function getDayLabel(iso: string, { weekday = false } = {}): string {
  const day = iso.slice(0, 10);
  const now = new Date();
  if (day === format(now, 'yyyy-MM-dd')) return 'Hoy';
  if (day === format(subDays(now, 1), 'yyyy-MM-dd')) return 'Ayer';
  const pattern = `${weekday ? 'EEEE, ' : ''}d 'de' MMMM${
    day.slice(0, 4) === format(now, 'yyyy') ? '' : " 'de' yyyy"
  }`;
  return capitalise(format(toLocalDay(iso), pattern, { locale: es }));
}

export interface DayGroup {
  day: string;
  transactions: Transaction[];
  /** Undefined when the day mixes currencies, which cannot be added up */
  total?: { amount: number; currency: string };
}

/** Splits a list sorted by date into days. */
export function groupByDay(transactions: Transaction[]): DayGroup[] {
  const groups = new Map<string, Transaction[]>();
  for (const tx of transactions) {
    const day = tx.date.slice(0, 10);
    groups.set(day, [...(groups.get(day) ?? []), tx]);
  }
  return [...groups].map(([day, items]) => {
    const currency = items[0]?.currency ?? 'EUR';
    return {
      day,
      transactions: items,
      total: items.every((tx) => tx.currency === currency)
        ? { amount: items.reduce((sum, tx) => sum + getSignedAmount(tx), 0), currency }
        : undefined,
    };
  });
}
