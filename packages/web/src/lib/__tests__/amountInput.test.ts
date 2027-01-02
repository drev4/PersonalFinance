import { describe, expect, it } from 'vitest';
import { amountToCents, cleanAmount } from '../amountInput';

describe('cleanAmount', () => {
  it.each([
    ['24,80', '24,80'],
    ['24.8', '24,8'],
    ['24,809', '24,80'],
    ['1.234,5', '1234,5'],
    ['1,234.50', '1234,50'],
    ['1.234', '1234'],
    [',5', '0,5'],
    ['007', '7'],
    ['-12 €', '12'],
    ['', ''],
  ])('turns %j into %j', (raw, clean) => expect(cleanAmount(raw)).toBe(clean));
});

describe('amountToCents', () => {
  it.each([
    ['24,80', 2480],
    ['1,1', 110],
    ['7,', 700],
    ['', 0],
  ])('reads %j as %i cents', (amount, cents) => expect(amountToCents(amount)).toBe(cents));
});
