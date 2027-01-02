import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { server } from '../../../test/server';
import { createWrapper } from '../../../test/utils';
import { makeXlsx, STATEMENT_ROWS } from '../../../test/xlsx';
import type { ImportTransactionsDTO } from '../../../types/api';
import { ImportDialog } from '../ImportDialog';

const BASE = 'http://localhost:3001';
let sent: ImportTransactionsDTO[];
const onShow = vi.fn();

const account = (_id: string, name: string, extra = {}): Record<string, unknown> => ({
  _id,
  name,
  type: 'checking',
  currency: 'EUR',
  currentBalance: 100000,
  isActive: true,
  ...extra,
});

beforeEach(() => {
  sent = [];
  onShow.mockClear();
  const known = new Set<string>();
  server.use(
    http.get(`${BASE}/accounts`, () =>
      HttpResponse.json({
        data: [
          account('acc-1', 'Nómina'),
          account('acc-2', 'Dólares', { currency: 'USD' }),
          account('acc-3', 'Bolsa', { type: 'investment' }),
        ],
      }),
    ),
    http.post(`${BASE}/transactions/bulk`, async ({ request }) => {
      const body = (await request.json()) as ImportTransactionsDTO;
      const { transactions } = body;
      sent.push(body);
      const fresh = transactions.filter((t) => !known.has(t.externalId));
      fresh.forEach((t) => known.add(t.externalId));
      return HttpResponse.json(
        { data: { created: fresh.length, duplicates: transactions.length - fresh.length } },
        { status: 201 },
      );
    }),
  );
});

function renderDialog(): () => void {
  const { queryClient } = createWrapper();
  return render(
    <QueryClientProvider client={queryClient}>
      <ImportDialog open onOpenChange={() => undefined} initialAccountId="" onShow={onShow} />
    </QueryClientProvider>,
  ).unmount;
}

async function choose(accountId: string): Promise<void> {
  await screen.findByRole('option', { name: 'Nómina' });
  fireEvent.change(screen.getByLabelText('Cuenta'), { target: { value: accountId } });
  fireEvent.change(screen.getByLabelText('Archivo'), {
    target: { files: [new File([makeXlsx(STATEMENT_ROWS)], 'movimientos.xlsx')] },
  });
  await screen.findByText('5 movimientos');
}

describe('ImportDialog', () => {
  it('imports the statement into the chosen account, once', async () => {
    const unmount = renderDialog();
    await choose('acc-1');
    expect(screen.queryByRole('option', { name: 'Bolsa' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Importar' })).toBeDisabled();

    fireEvent.click(screen.getByLabelText(/^Dejar el que tiene: 1\.000,00/));
    fireEvent.click(screen.getByRole('button', { name: 'Importar' }));
    expect(await screen.findByText('5 movimientos importados')).toBeInTheDocument();
    expect(sent[0]?.transactions.every((t) => t.accountId === 'acc-1')).toBe(true);
    expect(sent[0]).not.toHaveProperty('finalBalance');

    fireEvent.click(screen.getByRole('button', { name: 'Ver movimientos' }));
    expect(onShow).toHaveBeenCalledWith({
      accountId: 'acc-1',
      period: { from: '2026-11-30', to: '2026-12-03' },
    });
    unmount();

    renderDialog();
    await choose('acc-1');
    fireEvent.click(screen.getByLabelText(/^Poner el del extracto: 2\.440,00/));
    fireEvent.click(screen.getByRole('button', { name: 'Importar' }));
    expect(await screen.findByText('No había movimientos nuevos')).toBeInTheDocument();
    expect(screen.getByText('5 ya estaban y se han saltado')).toBeInTheDocument();
    expect(screen.getByText(/Saldo de Nómina: 2\.440,00/)).toBeInTheDocument();
    expect(sent[1]?.finalBalance).toBe(244000);
  });

  it('does not mix currencies', async () => {
    renderDialog();
    await choose('acc-2');
    expect(screen.getByRole('alert')).toHaveTextContent('en EUR y la cuenta en USD');
    expect(screen.getByRole('button', { name: 'Importar' })).toBeDisabled();
  });
});
