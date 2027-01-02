import { expect, it } from 'vitest';
import type { HoldingWithValue } from '../../types/api';
import { describeGain, getPortfolio } from '../portfolio';

const holding = (rest: Partial<HoldingWithValue>): HoldingWithValue =>
  ({
    assetType: 'etf',
    currency: 'EUR',
    currentPrice: 1,
    currentValue: 0,
    totalCost: 0,
    ...rest,
  }) as HoldingWithValue;
const toBase = (cents: number, currency: string): number | null =>
  ({ EUR: cents, USD: cents / 2 })[currency] ?? null;

it('adds up in the base currency and leaves out what it cannot value', () => {
  const portfolio = getPortfolio(
    [
      holding({ currentValue: 6000, totalCost: 5000 }),
      holding({ currentValue: 4000, totalCost: 6000, currency: 'USD', assetType: 'stock' }),
      holding({ currentValue: 9000, totalCost: 9000, currency: 'XXX' }),
      holding({ totalCost: 7000, currentPrice: undefined }),
    ],
    toBase,
  );
  expect(portfolio).toMatchObject({
    value: 8000,
    cost: 8000,
    gain: 0,
    unconverted: 1,
    unpriced: 1,
    byType: [
      { type: 'etf', percent: 75 },
      { type: 'stock', percent: 25 },
    ],
  });
});

it('says in words whether it is a gain or a loss', () => {
  expect(describeGain(64000, 'EUR')).toMatch(/^Ganas 640\s€$/);
  expect(describeGain(-3000, 'EUR')).toMatch(/^Pierdes 30\s€$/);
  expect(describeGain(0, 'EUR')).toBe('Ni ganas ni pierdes');
});
