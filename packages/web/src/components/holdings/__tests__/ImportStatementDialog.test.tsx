import { fireEvent, render, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, expect, it } from 'vitest';
import { ACCOUNT_CSV, ORDERS_CSV, TRANSACTIONS_CSV } from '../../../test/brokerFiles';
import { server } from '../../../test/server';
import { createWrapper } from '../../../test/utils';
import type { ImportOperationsDTO } from '../../../types/api';
import { ImportStatementDialog } from '../ImportStatementDialog';

const BASE = 'http://localhost:3001';
let sent: ImportOperationsDTO[];

const account = { _id: 'a1', name: 'Bróker', type: 'investment', currency: 'EUR', isActive: true };
const holding = { _id: 'h1', accountId: 'a1', symbol: 'X', currency: 'EUR', currentValue: 90000 };

function serve(holdings: object[]): void {
  server.use(
    http.get(`${BASE}/accounts`, () =>
      HttpResponse.json({ data: [{ ...account, currentBalance: 100000 }] }),
    ),
    http.get(`${BASE}/holdings`, () => HttpResponse.json({ data: holdings })),
    http.post(`${BASE}/holdings/import-operations`, async ({ request }) => {
      const body = (await request.json()) as ImportOperationsDTO;
      sent.push(body);
      const data = { created: body.operations.length, duplicates: 0, positions: 1, incomplete: [] };
      return HttpResponse.json({ data }, { status: 201 });
    }),
  );
}

async function open(files: [string, string][]): Promise<void> {
  const { Wrapper } = createWrapper();
  render(<ImportStatementDialog onClose={() => undefined} />, { wrapper: Wrapper });
  await screen.findByRole('option', { name: 'Bróker' });
  fireEvent.change(screen.getByLabelText('Cuenta'), { target: { value: 'a1' } });
  fireEvent.change(screen.getByLabelText('Archivos'), {
    target: { files: files.map(([name, text]) => new File([text], name)) },
  });
  await screen.findByRole('region', { name: 'Vista previa' });
}

const submit = (): boolean => fireEvent.click(screen.getByRole('button', { name: 'Importar' }));

beforeEach(() => {
  sent = [];
});

it('sends both DEGIRO files with the cash they end with', async () => {
  serve([]);
  await open([
    ['Transactions.csv', TRANSACTIONS_CSV],
    ['Account.csv', ACCOUNT_CSV],
  ]);
  expect(screen.getByLabelText(/Dinero sin invertir/)).toHaveValue('902,23');
  submit();

  expect(await screen.findByRole('status')).toHaveTextContent('8 movimientos importados');
  expect(sent[0]).toMatchObject({ accountId: 'a1', currency: 'EUR', cashBalance: 90223 });
});

it('asks for the cash and the name MyInvestor does not give', async () => {
  serve([holding]);
  await open([['Órdenes.csv', ORDERS_CSV]]);
  // The balance typed by hand may already count the investments
  expect(screen.getByRole('button', { name: 'Importar' })).toBeDisabled();
  expect(screen.getByText(/contarán dos veces/)).toBeInTheDocument();

  fireEvent.change(screen.getByLabelText(/Dinero sin invertir/), { target: { value: '0' } });
  fireEvent.change(screen.getByLabelText('Nombre de IE0000000025'), {
    target: { value: 'Fondo Mundo' },
  });
  submit();

  await screen.findByRole('status');
  expect(sent[0]?.cashBalance).toBe(0);
  expect(sent[0]?.operations.map((op) => op.name)).toEqual(['Fondo Mundo', 'Fondo Mundo']);
});

it('knows the cash of an account imported before', async () => {
  serve([{ ...holding, isin: 'IE0000000025', name: 'Fondo Mundo' }]);
  await open([['Órdenes.csv', ORDERS_CSV]]);
  expect(await screen.findByDisplayValue('100,00')).toBeInTheDocument();
  expect(screen.queryByLabelText(/Nombre de/)).not.toBeInTheDocument();
});
