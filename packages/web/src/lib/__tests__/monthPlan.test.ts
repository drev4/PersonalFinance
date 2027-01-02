import { describe, expect, it } from 'vitest';
import type { RecurringTransaction } from '../../api/recurring.api';
import type { Goal, Transaction } from '../../types/api';
import { getMonthPlan, monthlyGoalAmount } from '../monthPlan';

const now = new Date('2027-01-14T12:00:00');

function template(
  data: Partial<RecurringTransaction> & { nextDate: string },
): RecurringTransaction {
  const { nextDate, ...rest } = data;
  return {
    _id: 'r1',
    accountId: 'a1',
    type: 'expense',
    amount: 5800,
    currency: 'EUR',
    description: 'Luz',
    recurring: { frequency: 'monthly', interval: 1, nextDate },
    ...rest,
  } as RecurringTransaction;
}

function expense(amount: number, description: string): Transaction {
  return { _id: description, accountId: 'a1', type: 'expense', amount, description } as Transaction;
}

function goal(data: Partial<Goal>): Goal {
  return {
    targetAmount: 120000,
    currentAmount: 0,
    isActive: true,
    isCompleted: false,
    ...data,
  } as Goal;
}

const empty = { now, cashflow: [], recurring: [], transactions: [], goals: [] };

describe('getMonthPlan', () => {
  it('splits the income into fixed payments, goals, spending and what is left', () => {
    const plan = getMonthPlan({
      now,
      cashflow: [{ month: '2027-01', income: 285000, expenses: 88440, net: 196560 }] as never,
      recurring: [
        template({
          _id: 'rent',
          amount: 20000,
          description: 'Alquiler',
          nextDate: '2027-02-01T00:00:00.000Z',
        }),
        template({ nextDate: '2027-01-18T00:00:00.000Z' }),
      ],
      transactions: [expense(20000, 'Alquiler'), expense(68440, 'Compra')],
      goals: [goal({ deadline: '2027-07-01T00:00:00.000Z' })],
    });

    expect(plan).toMatchObject({
      income: 285000,
      fixed: 25800,
      goals: 20000,
      spent: 68440,
      free: 285000 - 25800 - 20000 - 68440,
      daysLeft: 18,
    });
    expect(plan.pending.map((p) => p.date)).toEqual(['2027-01-18']);
  });

  it('ignores the figures of other months', () => {
    const plan = getMonthPlan({
      ...empty,
      cashflow: [{ month: '2026-12', income: 100000, expenses: 50000, net: 50000 }] as never,
    });
    expect(plan).toMatchObject({ income: 0, spent: 0, free: 0 });
  });

  it('counts a weekly payment once per remaining week and stops at its end date', () => {
    const nextDate = '2027-01-15T00:00:00.000Z';
    const weekly = template({
      nextDate,
      recurring: {
        frequency: 'weekly',
        interval: 1,
        nextDate,
        endDate: '2027-01-25T00:00:00.000Z',
      },
    });
    expect(getMonthPlan({ ...empty, recurring: [weekly] }).pending.map((p) => p.date)).toEqual([
      '2027-01-15',
      '2027-01-22',
    ]);
  });

  it('adds recurring income still to come and goes negative when overspent', () => {
    const plan = getMonthPlan({
      ...empty,
      cashflow: [{ month: '2027-01', income: 0, expenses: 300000, net: -300000 }] as never,
      recurring: [
        template({ type: 'income', amount: 285000, nextDate: '2027-01-28T00:00:00.000Z' }),
      ],
      transactions: [expense(300000, 'Coche')],
    });
    expect(plan).toMatchObject({ income: 285000, free: -15000, pending: [] });
  });
});

describe('monthlyGoalAmount', () => {
  it('asks for everything when the goal ends this month', () => {
    expect(monthlyGoalAmount(goal({ deadline: '2027-01-31T00:00:00.000Z' }), now)).toBe(120000);
  });

  it('asks for nothing without a deadline, once overdue, or once reached', () => {
    expect(monthlyGoalAmount(goal({}), now)).toBe(0);
    expect(monthlyGoalAmount(goal({ deadline: '2027-01-13T00:00:00.000Z' }), now)).toBe(0);
    expect(
      monthlyGoalAmount(goal({ deadline: '2027-06-01T00:00:00.000Z', isCompleted: true }), now),
    ).toBe(0);
  });
});
