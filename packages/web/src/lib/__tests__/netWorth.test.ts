import { describe, expect, it } from 'vitest';
import type { Account, Debt, HoldingWithValue } from '../../types/api';
import { getNetWorthRows, getSince, getTrend } from '../netWorth';

const account = (_id: string, rest: Partial<Account> = {}): Account =>
  ({
    _id,
    type: 'checking',
    currency: 'EUR',
    currentBalance: 1000,
    includedInNetWorth: true,
    ...rest,
  }) as Account;
const debt = (_id: string, rest: Partial<Debt> = {}): Debt =>
  ({
    _id,
    currency: 'EUR',
    currentBalance: 1000,
    isActive: true,
    isPaidOff: false,
    ...rest,
  }) as Debt;
const holding = (accountId: string, currentValue: number): HoldingWithValue =>
  ({ _id: `h-${accountId}`, accountId, currentValue, currency: 'EUR' }) as HoldingWithValue;
const toBase = (cents: number, currency: string): number | null =>
  ({ EUR: cents, USD: cents / 2 })[currency] ?? null;
const now = new Date('2027-01-14T12:00:00');

describe('getNetWorthRows', () => {
  it('sorts by value in the base currency and separates what is owed', () => {
    const { assets, liabilities } = getNetWorthRows(
      [
        account('dollars', { currency: 'USD', currentBalance: 1500 }),
        account('euros'),
        account('card', { type: 'credit_card', currentBalance: 300 }),
      ],
      [],
      [debt('car'), debt('paid', { isPaidOff: true }), debt('deleted', { isActive: false })],
      'EUR',
      toBase,
    );
    expect(assets.map((row) => row.id)).toEqual(['euros', 'dollars']);
    expect(liabilities.map((row) => row.id)).toEqual(['car', 'card']);
  });

  it('marks the accounts the API leaves out of the total', () => {
    const { assets } = getNetWorthRows(
      [account('out', { includedInNetWorth: false }), account('other', { type: 'other' })],
      [],
      [],
      'EUR',
      toBase,
    );
    expect(assets.map((row) => row.kind === 'account' && row.isCounted)).toEqual([false, false]);
  });

  it('keeps the holdings of archived accounts, which still add up', () => {
    const { assets } = getNetWorthRows(
      [account('broker')],
      [holding('broker', 500), holding('archived', 700)],
      [],
      'EUR',
      toBase,
    );
    expect(assets.find((row) => row.kind === 'orphans')?.amount).toBe(700);
  });
});

describe('getTrend', () => {
  const point = (date: string, total: number) => ({ date, total }) as never;

  it("ends with today's total instead of today's snapshot", () => {
    const trend = getTrend(
      [point('2027-01-13T00:00:00.000Z', 100), point('2027-01-14T00:00:00.000Z', 150)],
      200,
      now,
    );
    expect(trend.map((p) => p.total)).toEqual([100, 200]);
  });

  it('is empty without earlier days', () => {
    expect(getTrend([point('2027-01-14T00:00:00.000Z', 150)], 200, now)).toEqual([]);
  });
});

it('says months only when they are whole', () => {
  expect(getSince(new Date('2026-07-15T12:00:00'), now)).toBe('hace seis meses');
  expect(getSince(new Date('2026-12-14T12:00:00'), now)).toBe('hace un mes');
  expect(getSince(new Date('2026-12-30T12:00:00'), now)).toBe('el 30 de diciembre');
});
