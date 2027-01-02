import { describe, expect, it } from 'vitest';
import { ACCOUNT_CSV, ORDERS_CSV, TRANSACTIONS_CSV } from '../../test/brokerFiles';
import { parseBrokerFiles, parseCsv } from '../brokerStatement';

const transactions = { name: 'Transactions.csv', text: TRANSACTIONS_CSV };
const account = { name: 'Account.csv', text: ACCOUNT_CSV };
const orders = { name: 'Órdenes.csv', text: ORDERS_CSV };

describe('parseCsv', () => {
  it('reads separators, quotes and line breaks inside quotes', () => {
    expect(parseCsv('a,"b, ""c""\nd"\r\n\r\n,e', ',')).toEqual([
      ['a', 'b, "c"\nd'],
      ['', 'e'],
    ]);
  });
});

describe('DEGIRO', () => {
  const statement = parseBrokerFiles([account, transactions]);
  const ofType = (type: string) => statement.operations.filter((op) => op.type === type);

  it('takes trades from Transactions only, each with its date and costs', () => {
    expect(ofType('sell')).toMatchObject([
      {
        date: '2025-03-03T16:00:00.000Z',
        isin: 'US0000000019',
        name: 'ACME, INC.',
        quantity: 4,
        amount: 49675,
        costs: 325,
        assetType: 'stock',
      },
    ]);
    expect(ofType('buy').map((op) => [op.date.slice(0, 10), op.quantity, op.amount])).toEqual([
      ['2024-01-10', 10, -100450],
      ['2024-01-15', 1, -105000],
      ['2024-01-15', 1, -105000],
      // The change of product that follows the split cancels itself out
      ['2025-06-05', 2, 0],
    ]);
  });

  it('drops the temporary name of a split', () => {
    expect(ofType('buy')[3]?.name).toBe('NEWCO AB');
  });

  it('tells identical executions apart, with the same ids in every file', () => {
    const ids = statement.operations.map((op) => op.externalId);
    expect(new Set(ids).size).toBe(ids.length);
    const [header, , , , , ...older] = TRANSACTIONS_CSV.split('\n');
    const shorter = parseBrokerFiles([{ name: 'a', text: [header, ...older].join('\n') }]);
    expect(shorter.operations).toHaveLength(3);
    shorter.operations.forEach((op) => expect(ids).toContain(op.externalId));
  });

  it('joins a dividend with its tax, in the euros the broker gave', () => {
    expect(ofType('dividend')).toMatchObject([
      {
        date: '2025-05-14T07:37:00.000Z',
        amount: 773,
        notes: '10,00 USD menos 1,50 USD de retención',
      },
    ]);
    // The last one has not been changed into euros
    expect(statement.notes).toEqual([expect.stringContaining('Un cobro en otra moneda')]);
  });

  it('counts a deposit once and leaves out internal transfers', () => {
    expect(ofType('deposit').map((op) => [op.date.slice(0, 10), op.amount])).toEqual([
      ['2024-01-09', 400000],
    ]);
    expect(ofType('fee').map((op) => op.amount)).toEqual([-250]);
    expect(statement.cash).toBe(90223);
  });

  it('says what it does not recognise', () => {
    const text = ACCOUNT_CSV.replace('Comisión de conectividad', 'Cosa rara');
    expect(parseBrokerFiles([{ name: 'a', text }]).notes).toEqual([
      expect.stringContaining('Falta el archivo Transactions'),
      expect.stringContaining('Un cobro'),
      expect.stringContaining('Cosa rara'),
    ]);
  });

  it('imports nothing when a row cannot be read', () => {
    const text = TRANSACTIONS_CSV.replace('"496,75"', '"?"');
    expect(() => parseBrokerFiles([{ name: 'a', text }])).toThrow('fila 5');
  });
});

describe('MyInvestor', () => {
  it('takes the finished orders', () => {
    const statement = parseBrokerFiles([orders]);
    expect(statement.operations).toMatchObject([
      { type: 'buy', date: '2026-11-04T00:00:00.000Z', quantity: 80, amount: -100050 },
      { type: 'buy', date: '2026-12-01T00:00:00.000Z', quantity: 39.5, amount: -50000 },
    ]);
    expect(statement.unnamed).toEqual(['IE0000000025']);
    expect(statement.cash).toBeUndefined();
    expect(statement.notes).toContainEqual(expect.stringContaining('cancelada'));
  });

  it('does not mix with DEGIRO', () => {
    expect(() => parseBrokerFiles([orders, account])).toThrow('por separado');
  });
});

it('rejects other files', () => {
  expect(() => parseBrokerFiles([{ name: 'x.csv', text: 'a,b\n1,2' }])).toThrow('«x.csv»');
});
