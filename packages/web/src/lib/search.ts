import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import {
  ArrowRightLeft,
  Calculator,
  TrendingUp,
  CreditCard,
  Home,
  Landmark,
  PieChart,
  Repeat,
  Settings,
  Target,
  TrendingDown,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { RecurringTransaction } from '../api/recurring.api';
import type { Account, Category, Goal, HoldingWithValue, Transaction } from '../types/api';
import { toLocalDay } from './days';
import { formatMoney, getAccountTypeLabel, getSignedAmount } from './formatters';
import { getTransactionIcon } from './icons';
import { formatPercent, getHoldingName, hasPrice } from './portfolio';

export interface SearchResult {
  id: string;
  group: 'Movimientos' | 'Cuentas' | 'Inversiones' | 'Ir a';
  icon: LucideIcon;
  name: string;
  meta?: string;
  /** Amount; results without one say "Abrir" */
  value?: string;
  isIncome?: boolean;
  to: string;
}

interface Page {
  name: string;
  /** Other words people use for it */
  also?: string;
  icon: LucideIcon;
  to: string;
  /** Offered before typing anything */
  isMain?: boolean;
}

const PAGES: Page[] = [
  { name: 'Inicio', icon: Home, to: '/dashboard', isMain: true },
  {
    name: 'Movimientos',
    also: 'transacciones',
    icon: ArrowRightLeft,
    to: '/transactions',
    isMain: true,
  },
  { name: 'Cuentas', also: 'patrimonio', icon: Landmark, to: '/accounts', isMain: true },
  { name: 'Presupuesto', also: 'plan', icon: Wallet, to: '/budgets', isMain: true },
  { name: 'Metas', also: 'ahorro', icon: Target, to: '/goals', isMain: true },
  {
    name: 'Inversiones',
    also: 'patrimonio cartera',
    icon: TrendingUp,
    to: '/holdings',
    isMain: true,
  },
  { name: 'En qué se va', also: 'informes gastos', icon: PieChart, to: '/reports' },
  { name: 'Deudas', also: 'préstamos hipoteca', icon: TrendingDown, to: '/debts' },
  {
    name: 'Pagos fijos',
    also: 'recurrentes suscripciones',
    icon: Repeat,
    to: '/transactions/recurring',
  },
  { name: 'Simular', also: 'simuladores', icon: Calculator, to: '/simulators' },
  { name: 'Ajustes', also: 'contraseña moneda idioma apariencia', icon: Settings, to: '/settings' },
];

const MAX_PER_KIND = 4;

/** Lower case and without accents, so "nomina" finds "Nómina". */
function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

function pageResult(page: Page): SearchResult {
  return { id: page.to, group: 'Ir a', icon: page.icon, name: page.name, to: page.to };
}

/** Where to go when nothing has been typed yet. */
export const MAIN_PAGES: SearchResult[] = PAGES.filter((p) => p.isMain).map(pageResult);

interface SearchData {
  query: string;
  /** Already filtered by the API */
  transactions: Transaction[];
  accounts: Account[];
  categories: Category[];
  holdings: HoldingWithValue[];
  recurring: RecurringTransaction[];
  goals: Goal[];
}

/** "18 de diciembre", with the year when it is not this one */
function dayText(iso: string): string {
  const isThisYear = iso.slice(0, 4) === format(new Date(), 'yyyy');
  return format(toLocalDay(iso), isThisYear ? "d 'de' MMMM" : "d 'de' MMMM 'de' yyyy", {
    locale: es,
  });
}

export function getSearchResults(data: SearchData): SearchResult[] {
  const query = fold(data.query);
  const matches = (...texts: (string | undefined)[]): boolean =>
    texts.some((text) => text !== undefined && fold(text).includes(query));

  const transactions = data.transactions.map((tx): SearchResult => {
    const day = tx.date.slice(0, 10);
    const account = data.accounts.find((a) => a._id === tx.accountId)?.name;
    return {
      id: tx._id,
      group: 'Movimientos',
      icon: getTransactionIcon(tx, data.categories),
      name: tx.description,
      meta: [dayText(tx.date), account].filter(Boolean).join(' · '),
      value: formatMoney(getSignedAmount(tx), tx.currency, { sign: true }),
      isIncome: tx.type === 'income' && !tx.transferToAccountId,
      to: `/transactions?desde=${day}&hasta=${day}&movimiento=${tx._id}`,
    };
  });

  const accounts = data.accounts
    .filter((a) => matches(a.name, a.institution))
    .slice(0, MAX_PER_KIND)
    .map(
      (a): SearchResult => ({
        id: a._id,
        group: 'Cuentas',
        icon: CreditCard,
        name: a.name,
        meta: a.institution || getAccountTypeLabel(a.type),
        value: formatMoney(a.currentBalance, a.currency),
        to: `/accounts/${a._id}`,
      }),
    );

  const holdings = data.holdings
    .filter((h) => matches(h.symbol, h.name, h.isin, h.assetType))
    .slice(0, MAX_PER_KIND)
    .map(
      (h): SearchResult => ({
        id: h._id,
        group: 'Inversiones',
        icon: TrendingUp,
        name: getHoldingName(h),
        meta: h.assetType.toUpperCase(),
        value: hasPrice(h)
          ? `${h.pnl < 0 ? '−' : '+'}${formatPercent(h.pnlPercentage)}`
          : 'Sin precio',
        isIncome: hasPrice(h) && h.pnl > 0,
        to: '/holdings',
      }),
    );

  const payments = data.recurring
    .filter((t) => matches(t.description))
    .slice(0, MAX_PER_KIND)
    .map(
      (t): SearchResult => ({
        id: `recurring-${t._id}`,
        group: 'Ir a',
        icon: Repeat,
        name: `${t.type === 'income' ? 'Ingreso fijo' : 'Pago fijo'}: ${t.description}`,
        meta: `${formatMoney(t.amount, t.currency)} el ${dayText(t.recurring.nextDate)}`,
        to: '/transactions/recurring',
      }),
    );

  const goals = data.goals
    .filter((g) => matches(g.name))
    .slice(0, MAX_PER_KIND)
    .map(
      (g): SearchResult => ({
        id: `goal-${g._id}`,
        group: 'Ir a',
        icon: Target,
        name: `Meta: ${g.name}`,
        to: '/goals',
      }),
    );

  const pages = PAGES.filter((p) => matches(p.name, p.also)).map(pageResult);

  return [...transactions, ...accounts, ...holdings, ...payments, ...goals, ...pages];
}
