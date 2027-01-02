import { describe, expect, it } from 'vitest';
import { makeXlsx, STATEMENT_ROWS } from '../../test/xlsx';
import { parseSantanderRows, readSantanderFile, toTransactions } from '../santander';

const HEADER = STATEMENT_ROWS[4]!;
const ids = (rows: string[][]): string[] =>
  toTransactions(parseSantanderRows(rows), 'acc', false).map((t) => t.externalId);

describe('Santander statement', () => {
  it('reads the movements of the Excel file', async () => {
    const file = new File([makeXlsx(STATEMENT_ROWS)], 'movimientos.xlsx');
    const statement = await readSantanderFile(file);

    expect(statement).toMatchObject({
      currency: 'EUR',
      balance: 244000,
      from: '2026-11-30',
      to: '2026-12-03',
    });
    expect(statement.movements.map((m) => [m.date, m.description, m.amount])).toEqual([
      ['2026-12-03', 'Nomina Empresa Inventada', 150000],
      ['2026-12-02', 'Compra Tienda & Cia', -1000],
      ['2026-12-02', 'Devolucion Tienda & Cia', 1000],
      ['2026-12-02', 'Compra Tienda & Cia', -1000],
      ['2026-11-30', 'Recibo Luz', -5000],
    ]);
  });

  it('gives identical rows different ids, and the same ones in another statement', () => {
    const all = ids(STATEMENT_ROWS);
    expect(new Set(all).size).toBe(5);

    const older = ids([HEADER, ...STATEMENT_ROWS.slice(7)]);
    expect(all).toEqual(expect.arrayContaining(older));
    const newer = ids([HEADER, ...STATEMENT_ROWS.slice(5, 9)]);
    expect(all).toEqual(expect.arrayContaining(newer));
  });

  it('makes positive amounts with a type', () => {
    const [income, expense] = toTransactions(parseSantanderRows(STATEMENT_ROWS), 'acc', true);
    expect(income).toMatchObject({ type: 'income', amount: 150000, skipsBalance: true });
    expect(expense).toMatchObject({ type: 'expense', amount: 1000, source: 'csv_import' });
  });

  it.each([
    ['another file', [['Fecha', 'Importe']], /no parece un extracto del Santander/],
    ['no movements', [HEADER], /no tiene movimientos/],
    [
      'an amount in another format',
      [HEADER, ['01/12/2026', '01/12/2026', 'Compra', '-10.5', '1,00', 'EUR']],
      /movimiento número 1/,
    ],
    [
      'an impossible day',
      [HEADER, ['31/02/2026', '01/12/2026', 'Compra', '-10,50', '1,00', 'EUR']],
      /movimiento número 1/,
    ],
  ])('rejects %s', (_, rows, message) => {
    expect(() => parseSantanderRows(rows)).toThrow(message);
  });

  it('rejects what is not an Excel file', async () => {
    await expect(readSantanderFile(new File(['hola'], 'a.xlsx'))).rejects.toThrow(/\.xlsx/);
  });
});
