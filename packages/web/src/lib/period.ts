import {
  addMonths,
  addWeeks,
  addYears,
  endOfMonth,
  format,
  startOfMonth,
  subMonths,
} from 'date-fns';
import { es } from 'date-fns/locale';
import { capitalise, toLocalDay } from './days';

/** Days as yyyy-MM-dd, both included; empty strings mean no limit. */
export interface Period {
  from: string;
  to: string;
}

export const ALL_TIME: Period = { from: '', to: '' };

export function monthPeriod(date: Date): Period {
  return {
    from: format(startOfMonth(date), 'yyyy-MM-dd'),
    to: format(endOfMonth(date), 'yyyy-MM-dd'),
  };
}

/** This month and the previous ones, newest first. */
export function recentMonths(now: Date, count: number): Period[] {
  return Array.from({ length: count }, (_, i) => monthPeriod(subMonths(startOfMonth(now), i)));
}

/** "Enero", "Diciembre de 2026", "1 ene – 15 ene" or "Todas las fechas". */
export function getPeriodLabel({ from, to }: Period, now = new Date()): string {
  if (!from && !to) return 'Todas las fechas';
  const short = (day: string): string =>
    format(toLocalDay(day), day.slice(0, 4) === format(now, 'yyyy') ? 'd MMM' : 'd MMM yyyy', {
      locale: es,
    });
  if (!to) return `Desde ${short(from)}`;
  if (!from) return `Hasta ${short(to)}`;

  const start = toLocalDay(from);
  if (monthPeriod(start).from === from && monthPeriod(start).to === to) {
    const pattern = from.slice(0, 4) === format(now, 'yyyy') ? 'MMMM' : "MMMM 'de' yyyy";
    return capitalise(format(start, pattern, { locale: es }));
  }
  return `${short(from)} – ${short(to)}`;
}

export type RepeatFrequency = 'weekly' | 'monthly' | 'yearly';

/** The first repetition of a movement that is still to come, as yyyy-MM-dd. */
export function nextRepeat(iso: string, frequency: RepeatFrequency, now = new Date()): string {
  const add = { weekly: addWeeks, monthly: addMonths, yearly: addYears }[frequency];
  const start = toLocalDay(iso);
  const today = format(now, 'yyyy-MM-dd');
  // Always counted from the original date, so the 31st does not drift to the 28th
  for (let n = 1; ; n++) {
    const day = format(add(start, n), 'yyyy-MM-dd');
    if (day > today) return day;
  }
}
