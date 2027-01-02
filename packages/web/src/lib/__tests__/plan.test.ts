import { describe, expect, it } from 'vitest';
import type { RecurringTransaction } from '../../api/recurring.api';
import type { Budget, BudgetItemProgress, Debt, Goal } from '../../types/api';
import { getBudgetWarning, moveBudget } from '../budget';
import { getPayoff } from '../debts';
import { getFreedAmount } from '../goals';
import { amortize, getMonthlyPayment } from '../loans';
import { paymentDays } from '../monthPlan';

const now = new Date('2027-01-14T12:00:00');

describe('loans', () => {
  it('settles a loan in its term, to the cent', () => {
    const payment = getMonthlyPayment(20000000, 3, 300);
    const rows = amortize({ balance: 20000000, annualRate: 3, payment, months: 300 });
    expect(payment).toBe(94842);
    expect(rows).toHaveLength(300);
    expect(rows?.[299]?.balance).toBe(0);
    expect(rows?.reduce((sum, r) => sum + r.principal, 0)).toBe(20000000);
  });

  it('handles loans without interest and payments that do not cover it', () => {
    expect(amortize({ balance: 1000, annualRate: 0, payment: 400 })?.map((r) => r.payment)).toEqual(
      [400, 400, 200],
    );
    expect(amortize({ balance: 100000, annualRate: 24, payment: 2000 })).toBeNull();
    expect(amortize({ balance: 100000, annualRate: 0, payment: 0 })).toBeNull();
  });
});

describe('getPayoff', () => {
  const debt = {
    currentBalance: 100000,
    interestRate: 0,
    minimumPayment: 25000,
    nextPaymentDate: '2027-01-20T00:00:00.000Z',
  } as Debt;
  const endOf = (d: Debt, extra = 0): string | undefined =>
    getPayoff(d, now, extra)?.end.toDateString();

  it('counts from the next payment, or from next month without one', () => {
    expect(endOf(debt)).toBe(new Date(2027, 3, 1).toDateString());
    expect(endOf({ ...debt, nextPaymentDate: undefined })).toBe(
      new Date(2027, 4, 1).toDateString(),
    );
  });

  it('ends earlier paying more', () => {
    expect(endOf(debt, 25000)).toBe(new Date(2027, 1, 1).toDateString());
  });
});

describe('getBudgetWarning', () => {
  const item = (categoryId: string, budgeted: number, spent: number): BudgetItemProgress =>
    ({
      categoryId,
      categoryName: categoryId,
      budgeted,
      spent,
      remaining: budgeted - spent,
      percentageUsed: (spent / budgeted) * 100,
    }) as BudgetItemProgress;
  const period = { start: '2027-01-01T00:00:00.000Z', end: '2027-01-31T23:59:59.999Z' };
  const budget = {
    items: [
      { categoryId: 'bars', amount: 20000 },
      { categoryId: 'fun', amount: 15000 },
    ],
  } as Budget;

  it('suggests moving a round amount from the category with most room', () => {
    const warning = getBudgetWarning(
      budget,
      [item('bars', 20000, 18650), item('fun', 15000, 3300)],
      period,
      now,
    );
    expect(warning).toMatchObject({
      item: { categoryId: 'bars' },
      isExceeded: false,
      daysLeft: 18,
      transfer: { from: { categoryId: 'fun' }, suggested: 5500, max: 11700 },
    });
  });

  it('says nothing when the spending keeps the pace', () => {
    const late = new Date('2027-01-30T12:00:00');
    expect(getBudgetWarning(budget, [item('bars', 20000, 17000)], period, late)).toBeNull();
    expect(getBudgetWarning(budget, [item('bars', 20000, 9000)], period, now)).toBeNull();
  });

  it('warns without a transfer when no other category has room', () => {
    const warning = getBudgetWarning(
      budget,
      [item('bars', 20000, 21000), item('fun', 15000, 14000)],
      period,
      now,
    );
    expect(warning).toMatchObject({ isExceeded: true });
    expect(warning?.transfer).toBeUndefined();
  });

  it('keeps the total when moving money', () => {
    expect(moveBudget(budget.items, 'fun', 'bars', 4000)).toEqual([
      { categoryId: 'bars', amount: 24000 },
      { categoryId: 'fun', amount: 11000 },
    ]);
  });
});

describe('getFreedAmount', () => {
  const goal = (name: string, left: number, deadline?: string): Goal =>
    ({ name, targetAmount: left, currentAmount: 0, deadline, isActive: true }) as Goal;

  it('brings the next goal forward with the money of the first one', () => {
    const freed = getFreedAmount(
      [goal('next', 150000, '2028-04-01'), goal('first', 120000, '2027-07-01')],
      now,
    );
    // 200 € + 100 € a month from July on: 900 € left take 3 months
    expect(freed).toMatchObject({ first: { name: 'first' }, amount: 20000 });
    expect(freed?.nextEnd.toDateString()).toBe(new Date(2027, 9, 1).toDateString());
  });

  it('needs two goals with a date', () => {
    expect(getFreedAmount([goal('a', 1000, '2027-07-01'), goal('b', 1000)], now)).toBeNull();
  });
});

describe('paymentDays', () => {
  const template = (recurring: RecurringTransaction['recurring']): RecurringTransaction =>
    ({ recurring }) as RecurringTransaction;

  it('projects months to come from the next date', () => {
    const monthly = template({ frequency: 'monthly', interval: 1, nextDate: '2027-01-31' });
    expect(paymentDays(monthly, '2027-02')).toEqual(['2027-02-28']);
    expect(paymentDays(monthly, '2027-03')).toEqual(['2027-03-31']);
    const quarterly = template({ frequency: 'monthly', interval: 3, nextDate: '2027-01-10' });
    expect(paymentDays(quarterly, '2027-02')).toEqual([]);
    expect(paymentDays(quarterly, '2027-04')).toEqual(['2027-04-10']);
  });

  it('stops at the end date', () => {
    const weekly = template({
      frequency: 'weekly',
      interval: 1,
      nextDate: '2027-01-18',
      endDate: '2027-01-26',
    });
    expect(paymentDays(weekly, '2027-01')).toEqual(['2027-01-18', '2027-01-25']);
  });
});
