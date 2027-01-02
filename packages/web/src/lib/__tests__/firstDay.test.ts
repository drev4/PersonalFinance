import { describe, expect, it } from 'vitest';
import type { Category, Goal } from '../../types/api';
import { goalFromMonthly, monthlyPayment, nextMonthDay } from '../firstDay';
import { monthlyGoalAmount } from '../monthPlan';

const NOW = new Date(2027, 0, 30, 10);

describe('nextMonthDay', () => {
  it('takes today as good and goes to the next month for the days gone', () => {
    expect(nextMonthDay(30, NOW)).toBe('2027-01-30');
    expect(nextMonthDay(31, NOW)).toBe('2027-01-31');
    expect(nextMonthDay(2, NOW)).toBe('2027-02-02');
  });

  it('uses the last day of shorter months', () => {
    expect(nextMonthDay(29, NOW)).toBe('2027-02-28');
    expect(nextMonthDay(31, new Date(2027, 3, 5))).toBe('2027-04-30');
  });
});

describe('goalFromMonthly', () => {
  it('asks for that amount each month', () => {
    const goal = goalFromMonthly({ name: 'Viaje', icon: 'Plane' }, 15000, 12, NOW);
    expect(goal).toMatchObject({ targetAmount: 180000, deadline: '2028-01-30' });
    expect(monthlyGoalAmount({ ...goal, isActive: true } as Goal, NOW)).toBe(15000);
  });
});

describe('monthlyPayment', () => {
  const categories = [
    { _id: 'in', type: 'income', name: 'Hogar' },
    { _id: 'out', type: 'expense', name: 'Hogar' },
  ] as Category[];
  const entry = { type: 'expense', name: 'Luz', amount: 5800, day: 18 } as const;
  const account = { accountId: 'acc-1', currency: 'EUR' };

  it('finds its category among those of the same type', () => {
    expect(monthlyPayment({ ...entry, category: 'Hogar' }, account, categories, NOW)).toMatchObject(
      { categoryId: 'out', frequency: 'monthly', nextDate: '2027-02-18' },
    );
    expect(monthlyPayment(entry, account, categories, NOW).categoryId).toBeUndefined();
  });
});
