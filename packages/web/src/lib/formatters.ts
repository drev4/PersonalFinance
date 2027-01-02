import { format, formatDistanceToNow, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import type { AccountType, Transaction, TransactionType } from '../types/api';

// ─── Currency ─────────────────────────────────────────────────────────────────

/**
 * Formats an amount in cents to a human-readable currency string.
 * Backend stores amounts as integers (cents). We divide by 100 before displaying.
 */
export function formatCurrency(amountInCents: number, currency: string, locale = 'es-ES'): string {
  const amount = amountInCents / 100;
  const currencyCode = currency && currency.length === 3 ? currency.toUpperCase() : 'EUR';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: currencyCode,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    useGrouping: true,
  }).format(amount);
}

interface MoneyOptions {
  /** Also mark positive amounts with a plus sign. */
  sign?: boolean;
  /** Drop the decimals when they are zero ("1.120 €") or always ("35 €"). */
  decimals?: 'always' | 'auto' | 'never';
}

/** Like formatCurrency, with a real minus sign and optional decimals. Amount in cents. */
export function formatMoney(
  amountInCents: number,
  currency: string,
  { sign = false, decimals = 'always' }: MoneyOptions = {},
): string {
  const rounded = decimals === 'never' ? Math.round(amountInCents / 100) * 100 : amountInCents;
  const digits = decimals === 'never' || (decimals === 'auto' && rounded % 100 === 0) ? 0 : 2;
  const text = new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: currency.length === 3 ? currency.toUpperCase() : 'EUR',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    useGrouping: true,
  }).format(Math.abs(rounded) / 100);
  if (rounded < 0) return `−${text}`;
  return sign && rounded > 0 ? `+${text}` : text;
}

/** "€" */
export function currencySymbol(currency: string): string {
  return (
    new Intl.NumberFormat('es-ES', { style: 'currency', currency })
      .formatToParts(0)
      .find((part) => part.type === 'currency')?.value ?? currency
  );
}

// ─── Date ─────────────────────────────────────────────────────────────────────

export function formatDate(
  dateStr: string,
  formatType: 'short' | 'long' | 'relative' = 'short',
): string {
  const date = parseISO(dateStr);

  switch (formatType) {
    case 'long':
      return format(date, "d 'de' MMMM 'de' yyyy", { locale: es });
    case 'relative':
      return formatDistanceToNow(date, { addSuffix: true, locale: es });
    case 'short':
    default:
      return format(date, 'dd/MM/yyyy', { locale: es });
  }
}

// ─── Percentage ───────────────────────────────────────────────────────────────

export function formatPercentage(value: number, decimals = 2): string {
  return `${value.toFixed(decimals)}%`;
}

// ─── Account type labels ──────────────────────────────────────────────────────

const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  checking: 'Cuenta corriente',
  savings: 'Ahorro',
  cash: 'Efectivo',
  credit_card: 'Tarjeta de crédito',
  real_estate: 'Inmueble',
  vehicle: 'Vehículo',
  loan: 'Préstamo',
  mortgage: 'Hipoteca',
  crypto: 'Cripto',
  investment: 'Inversión',
  other: 'Otro',
};

export function getAccountTypeLabel(type: AccountType): string {
  return ACCOUNT_TYPE_LABELS[type] ?? 'Desconocido';
}

const LIABILITY_TYPES: readonly AccountType[] = ['loan', 'mortgage', 'credit_card'];

/** The balance of these accounts is what is owed, stored as a positive number. */
export function isLiabilityType(type: AccountType): boolean {
  return LIABILITY_TYPES.includes(type);
}

// ─── Account type icons (Lucide icon names) ───────────────────────────────────

const ACCOUNT_TYPE_ICONS: Record<AccountType, string> = {
  checking: 'Landmark',
  savings: 'PiggyBank',
  cash: 'Banknote',
  credit_card: 'CreditCard',
  real_estate: 'Home',
  vehicle: 'Car',
  loan: 'FileText',
  mortgage: 'Building2',
  crypto: 'Bitcoin',
  investment: 'TrendingUp',
  other: 'Wallet',
};

export function getAccountTypeIcon(type: AccountType): string {
  return ACCOUNT_TYPE_ICONS[type] ?? 'Wallet';
}

// ─── Transaction type colors ──────────────────────────────────────────────────

const TRANSACTION_TYPE_COLORS: Record<TransactionType, string> = {
  income: 'text-green-600',
  expense: 'text-red-600',
  transfer: 'text-blue-600',
  adjustment: 'text-yellow-600',
};

export function getTransactionTypeColor(type: TransactionType): string {
  return TRANSACTION_TYPE_COLORS[type] ?? 'text-gray-600';
}

// ─── Transaction amounts ──────────────────────────────────────────────────────

type SignableTransaction = Pick<Transaction, 'type' | 'amount' | 'direction'>;

/** Stored amounts are always positive; this is the effect on the account balance. */
export function getSignedAmount(tx: SignableTransaction): number {
  const isOutgoing =
    tx.type === 'expense' ||
    tx.type === 'transfer' ||
    (tx.type === 'adjustment' && tx.direction === 'out');
  return isOutgoing ? -tx.amount : tx.amount;
}

export function getTransactionTypeLabel(
  tx: Pick<Transaction, 'type' | 'transferToAccountId'>,
): string {
  if (tx.type === 'transfer' || tx.transferToAccountId) return 'Transferencia';
  if (tx.type === 'adjustment') return 'Ajuste';
  return tx.type === 'income' ? 'Ingreso' : 'Gasto';
}
