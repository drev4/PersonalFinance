import type { AssetType, HoldingWithValue } from '../types/api';
import { formatMoney } from './formatters';
import type { ToBase } from './netWorth';

export interface Portfolio {
  value: number;
  cost: number;
  gain: number;
  /** Gain over the cost; 0 when nothing was paid */
  gainPercent: number;
  /** Largest first */
  byType: { type: AssetType; value: number; percent: number }[];
  /** Left out because their currency has no exchange rate */
  unconverted: number;
  /** Left out because their price is unknown, which is not the same as being worth nothing */
  unpriced: number;
}

/** Imported holdings may have an ISIN for a symbol, which says nothing to people. */
export function getHoldingName(holding: HoldingWithValue): string {
  return holding.name ?? holding.symbol;
}

export function hasPrice(holding: HoldingWithValue): boolean {
  return Boolean(holding.currentPrice);
}

/** Totals in the user's currency. */
export function getPortfolio(holdings: HoldingWithValue[], toBase: ToBase): Portfolio {
  const types = new Map<AssetType, number>();
  let value = 0;
  let cost = 0;
  let unconverted = 0;
  const priced = holdings.filter(hasPrice);
  for (const holding of priced) {
    const holdingValue = toBase(holding.currentValue, holding.currency);
    const holdingCost = toBase(holding.totalCost, holding.currency);
    if (holdingValue === null || holdingCost === null) {
      unconverted += 1;
      continue;
    }
    value += holdingValue;
    cost += holdingCost;
    types.set(holding.assetType, (types.get(holding.assetType) ?? 0) + holdingValue);
  }
  return {
    value,
    cost,
    gain: value - cost,
    gainPercent: cost > 0 ? ((value - cost) / cost) * 100 : 0,
    byType: [...types]
      .map(([type, amount]) => ({
        type,
        value: amount,
        percent: value > 0 ? (amount / value) * 100 : 0,
      }))
      .filter((t) => t.value > 0)
      .sort((a, b) => b.value - a.value),
    unconverted,
    unpriced: holdings.length - priced.length,
  };
}

/** "11,7 %", without sign: the words around it say whether it is a gain. */
export function formatPercent(value: number, decimals = 1): string {
  return `${Math.abs(value).toLocaleString('es-ES', { maximumFractionDigits: decimals })} %`;
}

/** "+8,2 %" or "−3 %" */
export function formatSignedPercent(value: number): string {
  return `${value < 0 ? '−' : '+'}${formatPercent(value)}`;
}

/** "640 €"; small amounts keep their cents. */
export function formatGain(cents: number, currency: string): string {
  const amount = Math.abs(cents);
  return formatMoney(amount, currency, { decimals: amount >= 10000 ? 'never' : 'auto' });
}

/** "Ganas 640 €", "Pierdes 30 €" or "Ni ganas ni pierdes". */
export function describeGain(cents: number, currency: string): string {
  const amount = Math.round(cents);
  if (amount === 0) return 'Ni ganas ni pierdes';
  return `${amount > 0 ? 'Ganas' : 'Pierdes'} ${formatGain(amount, currency)}`;
}
