import type { IInvestmentOperation } from './investmentOperation.model.js';

const MS_PER_YEAR = 365.25 * 24 * 60 * 60 * 1000;
/** Brokers give up to 6 decimals; less than this is rounding, not shares */
const EPSILON = 1e-7;

type Trade = Pick<IInvestmentOperation, 'type' | 'date' | 'quantity' | 'amount' | 'costs'>;

export interface Position {
  quantity: number;
  /** Cents paid for what is left, commissions included */
  cost: number;
  /** Cents per share in the last trade with a price */
  lastPrice?: number;
  lastPriceAt?: Date;
  /** More was sold than bought: the file misses earlier purchases */
  isIncomplete: boolean;
}

/** Replays the purchases and sales of one security, at weighted average cost. */
export function getPosition(operations: Trade[]): Position {
  const trades = operations
    .filter((op) => op.type === 'buy' || op.type === 'sell')
    .sort(
      // Within the same minute, purchases first
      (a, b) => a.date.getTime() - b.date.getTime() || a.type.localeCompare(b.type),
    );
  const position: Position = { quantity: 0, cost: 0, isIncomplete: false };
  for (const { type, date, quantity = 0, amount, costs = 0 } of trades) {
    const price = quantity > 0 ? Math.abs(amount + costs) / quantity : 0;
    if (price > 0) {
      position.lastPrice = price;
      position.lastPriceAt = date;
    }
    if (type === 'buy') {
      position.quantity += quantity;
      position.cost -= amount;
      continue;
    }
    if (quantity > position.quantity + EPSILON) position.isIncomplete = true;
    const left = Math.max(position.quantity - quantity, 0);
    position.cost = left > EPSILON ? position.cost * (left / position.quantity) : 0;
    position.quantity = left > EPSILON ? left : 0;
  }
  position.quantity = Number(position.quantity.toFixed(8));
  return position;
}

interface CashFlow {
  date: Date;
  amount: number;
}

/**
 * Money-weighted annual return (XIRR) as a percentage, which is what makes the dates matter.
 * Null under a year, where annualising exaggerates, and when the flows have no single answer.
 */
export function getAnnualReturn(flows: CashFlow[], value: number, now: Date): number | null {
  const all = [...flows, { date: now, amount: value }].filter((flow) => flow.amount !== 0);
  const start = Math.min(...all.map((flow) => flow.date.getTime()));
  if (all.length < 2 || now.getTime() - start < MS_PER_YEAR) return null;

  const presentValue = (rate: number): number =>
    all.reduce(
      (sum, { date, amount }) =>
        sum + amount / (1 + rate) ** ((date.getTime() - start) / MS_PER_YEAR),
      0,
    );
  let low = -0.99;
  let high = 10;
  const lowSign = Math.sign(presentValue(low));
  if (lowSign === 0 || lowSign === Math.sign(presentValue(high))) return null;
  for (let i = 0; i < 100; i++) {
    const middle = (low + high) / 2;
    if (Math.sign(presentValue(middle)) === lowSign) low = middle;
    else high = middle;
  }
  return Math.round(low * 10000) / 100;
}
