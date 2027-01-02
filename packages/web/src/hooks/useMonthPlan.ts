import { endOfMonth, format, startOfMonth } from 'date-fns';
import { useMemo } from 'react';
import { getMonthPlan, type MonthPlan } from '../lib/monthPlan';
import { useDashboardCashflow } from './useDashboard';
import { useGoals } from './useGoals';
import { useRecurring } from './useRecurring';
import { useTransactions } from './useTransactions';

interface UseMonthPlanResult {
  /** Undefined until every part of it is known: a partial figure would be wrong. */
  plan: MonthPlan | undefined;
  isError: boolean;
  retry: () => void;
}

export function useMonthPlan(): UseMonthPlanResult {
  const today = format(new Date(), 'yyyy-MM-dd');
  const now = useMemo(() => new Date(`${today}T12:00:00`), [today]);

  const cashflow = useDashboardCashflow(1);
  const recurring = useRecurring();
  const goals = useGoals();
  const month = useTransactions({
    type: 'expense',
    from: format(startOfMonth(now), 'yyyy-MM-dd'),
    to: `${format(endOfMonth(now), 'yyyy-MM-dd')}T23:59:59.999Z`,
    limit: 200,
  });
  const queries = [cashflow, recurring, goals, month];

  const plan = useMemo(
    () =>
      cashflow.data && recurring.data && goals.data && month.data
        ? getMonthPlan({
            now,
            cashflow: cashflow.data,
            recurring: recurring.data,
            goals: goals.data,
            transactions: month.data.data,
          })
        : undefined,
    [now, cashflow.data, recurring.data, goals.data, month.data],
  );

  return {
    plan,
    isError: queries.some((query) => query.isError),
    retry: () => queries.forEach((query) => query.isError && void query.refetch()),
  };
}
