import { describe, expect, it } from 'vitest';
import { getSignedAmount, getTransactionTypeLabel } from '../formatters';

describe('getSignedAmount', () => {
  it.each([
    ['income', undefined, 100],
    ['expense', undefined, -100],
    ['transfer', undefined, -100],
    ['adjustment', 'in', 100],
    ['adjustment', 'out', -100],
  ] as const)('%s (%s) → %i', (type, direction, expected) => {
    expect(getSignedAmount({ type, direction, amount: 100 })).toBe(expected);
  });
});

describe('getTransactionTypeLabel', () => {
  it('labels both legs of a transfer as a transfer', () => {
    expect(getTransactionTypeLabel({ type: 'transfer', transferToAccountId: 'b' })).toBe(
      'Transferencia',
    );
    expect(getTransactionTypeLabel({ type: 'income', transferToAccountId: 'b' })).toBe(
      'Transferencia',
    );
    expect(getTransactionTypeLabel({ type: 'income' })).toBe('Ingreso');
  });
});
