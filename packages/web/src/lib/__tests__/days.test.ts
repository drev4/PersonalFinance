import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Transaction } from '../../types/api';
import { getDayLabel, groupByDay } from '../days';
import { getPeriodLabel, monthPeriod, nextRepeat } from '../period';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2027, 0, 14, 10));
});
afterEach(() => void vi.useRealTimers());

const tx = (day: string, amount: number, extra: Partial<Transaction> = {}): Transaction =>
  ({
    _id: `${day}-${amount}`,
    date: `${day}T00:00:00.000Z`,
    amount,
    type: 'expense',
    currency: 'EUR',
    ...extra,
  }) as Transaction;

describe('getDayLabel', () => {
  it('names the day', () => {
    expect(getDayLabel('2027-01-14T00:00:00.000Z', { weekday: true })).toBe('Hoy');
    expect(getDayLabel('2027-01-13')).toBe('Ayer');
    expect(getDayLabel('2027-01-11', { weekday: true })).toBe('Lunes, 11 de enero');
    expect(getDayLabel('2026-12-31')).toBe('31 de diciembre de 2026');
  });
});

describe('groupByDay', () => {
  it('adds up each day with income and expenses', () => {
    const groups = groupByDay([
      tx('2027-01-14', 300),
      tx('2027-01-14', 1000, { type: 'income' }),
      tx('2027-01-13', 50),
    ]);
    expect(groups.map((g) => [g.day, g.total?.amount])).toEqual([
      ['2027-01-14', 700],
      ['2027-01-13', -50],
    ]);
  });

  it('gives no total when the currencies differ', () => {
    const [group] = groupByDay([tx('2027-01-14', 300), tx('2027-01-14', 20, { currency: 'USD' })]);
    expect(group?.total).toBeUndefined();
  });
});

describe('getPeriodLabel', () => {
  it('names whole months and describes the rest', () => {
    expect(getPeriodLabel(monthPeriod(new Date(2027, 0, 5)))).toBe('Enero');
    expect(getPeriodLabel(monthPeriod(new Date(2026, 11, 5)))).toBe('Diciembre de 2026');
    expect(getPeriodLabel({ from: '', to: '' })).toBe('Todas las fechas');
    expect(getPeriodLabel({ from: '2027-01-02', to: '2027-01-09' })).toBe('2 ene – 9 ene');
    expect(getPeriodLabel({ from: '2027-01-02', to: '' })).toBe('Desde 2 ene');
  });
});

describe('nextRepeat', () => {
  it('skips the repetitions that are already past', () => {
    expect(nextRepeat('2027-01-11', 'monthly')).toBe('2027-02-11');
    expect(nextRepeat('2026-10-31', 'monthly')).toBe('2027-01-31');
    expect(nextRepeat('2027-01-07', 'weekly')).toBe('2027-01-21');
    expect(nextRepeat('2026-01-10', 'yearly')).toBe('2028-01-10');
  });
});
