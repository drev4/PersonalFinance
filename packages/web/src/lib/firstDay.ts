import { addMonths, format, getDaysInMonth } from 'date-fns';
import type { CreateRecurringDTO } from '../api/recurring.api';
import type { Category, CreateGoalDTO } from '../types/api';

export const COMMON_PAYMENTS: { name: string; category?: string }[] = [
  { name: 'Alquiler o hipoteca', category: 'Hogar' },
  { name: 'Luz', category: 'Hogar' },
  { name: 'Agua', category: 'Hogar' },
  { name: 'Gas', category: 'Hogar' },
  { name: 'Internet y móvil', category: 'Hogar' },
  { name: 'Seguro' },
  { name: 'Gimnasio' },
  { name: 'Préstamo' },
];

export const GOAL_IDEAS = [
  { label: 'Imprevistos', name: 'Colchón para imprevistos', icon: 'PiggyBank' },
  { label: 'Un viaje', name: 'Viaje', icon: 'Plane' },
  { label: 'Un coche', name: 'Coche', icon: 'Car' },
  { label: 'Una casa', name: 'Casa', icon: 'Home' },
];

/** The next time the calendar shows that day, today included; the last one in shorter months. */
export function nextMonthDay(day: number, now: Date): string {
  const inMonth = (month: Date): Date =>
    new Date(month.getFullYear(), month.getMonth(), Math.min(day, getDaysInMonth(month)));
  const thisMonth = inMonth(now);
  const today = format(now, 'yyyy-MM-dd');
  return format(thisMonth, 'yyyy-MM-dd') >= today
    ? format(thisMonth, 'yyyy-MM-dd')
    : format(inMonth(addMonths(now, 1)), 'yyyy-MM-dd');
}

/** A goal that asks for exactly `monthly` each month until it ends. */
export function goalFromMonthly(
  goal: { name: string; icon: string },
  monthly: number,
  months: number,
  now: Date,
): CreateGoalDTO {
  return {
    ...goal,
    targetAmount: monthly * months,
    currentAmount: 0,
    deadline: format(addMonths(now, months), 'yyyy-MM-dd'),
  };
}

interface MonthlyEntry {
  type: CreateRecurringDTO['type'];
  name: string;
  amount: number;
  day: number;
  /** Name of one of the categories every account starts with */
  category?: string;
}

/** Something that is charged or paid every month, from its next date on. */
export function monthlyPayment(
  entry: MonthlyEntry,
  account: { accountId: string; currency: string },
  categories: Category[],
  now: Date,
): CreateRecurringDTO {
  return {
    ...account,
    type: entry.type,
    amount: entry.amount,
    description: entry.name,
    categoryId: categories.find((c) => c.type === entry.type && c.name === entry.category)?._id,
    frequency: 'monthly',
    interval: 1,
    nextDate: nextMonthDay(entry.day, now),
  };
}
