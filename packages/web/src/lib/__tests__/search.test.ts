import { describe, expect, it } from 'vitest';
import type { RecurringTransaction } from '../../api/recurring.api';
import type { Account, HoldingWithValue, Transaction } from '../../types/api';
import { getSearchResults } from '../search';

const EMPTY = {
  transactions: [],
  accounts: [],
  categories: [],
  holdings: [],
  recurring: [],
  goals: [],
};
const account = {
  _id: 'acc-1',
  name: 'Cuenta nómina',
  type: 'checking',
  currency: 'EUR',
  currentBalance: 120000,
} as Account;

describe('getSearchResults', () => {
  it('describes a movement and opens it on its day', () => {
    const [result] = getSearchResults({
      ...EMPTY,
      query: 'luz',
      accounts: [account],
      transactions: [
        {
          _id: 'tx-1',
          type: 'expense',
          amount: 6120,
          currency: 'EUR',
          description: 'Luz',
          date: '2020-12-18T00:00:00.000Z',
          accountId: 'acc-1',
          tags: [],
        } as unknown as Transaction,
      ],
    });
    expect(result).toMatchObject({
      group: 'Movimientos',
      meta: '18 de diciembre de 2020 · Cuenta nómina',
      value: expect.stringMatching(/^−61,20/),
      isIncome: false,
      to: '/transactions?desde=2020-12-18&hasta=2020-12-18&movimiento=tx-1',
    });
  });

  it('ignores accents and capitals', () => {
    const results = getSearchResults({ ...EMPTY, query: 'NOMINA', accounts: [account] });
    expect(results.map((r) => r.to)).toEqual(['/accounts/acc-1']);
  });

  it('offers fixed payments and pages, also by other names', () => {
    const recurring = [
      {
        _id: 'r-1',
        type: 'expense',
        amount: 5800,
        currency: 'EUR',
        description: 'Luz',
        recurring: { frequency: 'monthly', interval: 1, nextDate: '2020-01-18T00:00:00.000Z' },
      } as RecurringTransaction,
    ];
    expect(getSearchResults({ ...EMPTY, query: 'luz', recurring })[0]).toMatchObject({
      group: 'Ir a',
      name: 'Pago fijo: Luz',
    });
    expect(getSearchResults({ ...EMPTY, query: 'suscripciones' }).map((r) => r.name)).toEqual([
      'Pagos fijos',
    ]);
  });

  it('keeps the sign of a loss', () => {
    const holdings = [
      {
        _id: 'h-1',
        symbol: 'BTC',
        assetType: 'crypto',
        currency: 'USD',
        currentPrice: 100,
        pnl: -500,
        pnlPercentage: -12.5,
      } as unknown as HoldingWithValue,
    ];
    expect(getSearchResults({ ...EMPTY, query: 'btc', holdings })[0]?.value).toBe('−12,5 %');
  });
});
