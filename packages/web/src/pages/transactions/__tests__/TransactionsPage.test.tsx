import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { server } from '../../../test/server';
import { createWrapper } from '../../../test/utils';
import TransactionsPage from '../TransactionsPage';

const BASE = 'http://localhost:3001';
const today = new Date().toISOString();

interface Tx {
  _id: string;
  description: string;
  amount: number;
  categoryId?: string;
  [key: string]: unknown;
}

let txs: Tx[];
let rules: Record<string, unknown>[];
let requests: URLSearchParams[];

const makeTx = (_id: string, description: string, amount: number, extra = {}): Tx => ({
  _id,
  description,
  amount,
  type: 'expense',
  currency: 'EUR',
  accountId: 'acc-1',
  date: today,
  tags: [],
  ...extra,
});

function setWide(isWide: boolean): void {
  vi.stubGlobal('matchMedia', () => ({
    matches: isWide,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

beforeEach(() => {
  setWide(true);
  rules = [];
  requests = [];
  txs = [
    makeTx('t1', 'Mercado', 2480, { categoryId: 'food' }),
    makeTx('t2', 'PAYPAL *4429', 1250),
    makeTx('t3', 'Kiosco', 300),
    makeTx('t4', 'A ahorro', 5000, { type: 'transfer', transferToAccountId: 'acc-2' }),
  ];
  server.use(
    http.get(`${BASE}/accounts`, () =>
      HttpResponse.json({
        data: [
          { _id: 'acc-1', name: 'Nómina', type: 'checking', currency: 'EUR', isActive: true },
          { _id: 'acc-2', name: 'Ahorro', type: 'savings', currency: 'EUR', isActive: true },
        ],
      }),
    ),
    http.get(`${BASE}/categories`, () =>
      HttpResponse.json({
        data: [
          { _id: 'food', name: 'Comida', type: 'expense', isActive: true },
          { _id: 'fun', name: 'Ocio', type: 'expense', isActive: true },
        ],
      }),
    ),
    http.get(`${BASE}/category-rules`, () => HttpResponse.json({ data: rules })),
    http.post(`${BASE}/category-rules`, async ({ request }) => {
      rules.push((await request.json()) as Record<string, unknown>);
      return HttpResponse.json({ data: {} }, { status: 201 });
    }),
    http.get(`${BASE}/transactions/recurring`, () => HttpResponse.json({ data: [] })),
    http.get(`${BASE}/transactions/tags`, () => HttpResponse.json({ data: [] })),
    http.get(`${BASE}/transactions`, ({ request }) => {
      const params = new URL(request.url).searchParams;
      requests.push(params);
      const data = txs.filter(
        (tx) =>
          params.get('uncategorized') !== 'true' || (!tx.categoryId && tx['type'] !== 'transfer'),
      );
      return HttpResponse.json({
        data: { data, meta: { page: 1, total: data.length, totalPages: 1 } },
      });
    }),
    http.patch(`${BASE}/transactions/:id`, async ({ request, params }) => {
      const body = (await request.json()) as Partial<Tx>;
      txs = txs.map((tx) => (tx._id === params['id'] ? { ...tx, ...body } : tx));
      return HttpResponse.json({ data: txs.find((tx) => tx._id === params['id']) });
    }),
  );
});
afterEach(() => void vi.unstubAllGlobals());

function renderPage(path = '/transactions'): void {
  const { queryClient } = createWrapper();
  const router = createMemoryRouter([{ path: '/transactions', element: <TransactionsPage /> }], {
    initialEntries: [path],
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

const detail = (): HTMLElement =>
  screen.getByRole('complementary', { name: 'Detalle del movimiento' });

describe('TransactionsPage', () => {
  it('groups the list by day with its total', async () => {
    renderPage();
    const list = within(await screen.findByRole('region', { name: 'Movimientos' }));
    expect(await list.findByRole('button', { name: /Mercado/ })).toBeInTheDocument();
    expect(list.getByRole('heading', { level: 2 })).toHaveTextContent('−90,30');
  });

  it('classifies one movement after another', async () => {
    renderPage('/transactions?sinCategoria=1');
    expect(await within(detail()).findByText('PAYPAL *4429')).toBeInTheDocument();

    fireEvent.click(await within(detail()).findByRole('button', { name: 'Ocio' }));
    fireEvent.click(within(detail()).getByRole('button', { name: 'Guardar y ver el siguiente' }));

    expect(await within(detail()).findByText('Kiosco')).toBeInTheDocument();
    expect(txs[1]?.categoryId).toBe('fun');
    expect(rules).toEqual([]);

    fireEvent.click(within(detail()).getByRole('button', { name: 'Ocio' }));
    fireEvent.click(await within(detail()).findByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Todo clasificado')).toBeInTheDocument();
  });

  it('creates a rule when asked to always use the category', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /PAYPAL/ }));
    fireEvent.click(await within(detail()).findByRole('button', { name: 'Ocio' }));
    fireEvent.click(within(detail()).getByRole('checkbox'));
    fireEvent.click(within(detail()).getByRole('button', { name: 'Guardar y ver el siguiente' }));

    await waitFor(() => expect(txs[1]?.categoryId).toBe('fun'));
    expect(rules).toEqual([{ categoryId: 'fun', keywords: ['PAYPAL *4429'], priority: 0 }]);
  });

  it('offers no category for a transfer', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /A ahorro/ }));
    expect(await within(detail()).findByText('Transferencia')).toBeInTheDocument();
    expect(within(detail()).queryByText('¿En qué lo gastaste?')).not.toBeInTheDocument();
    expect(within(detail()).queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument();
  });

  it('filters by account and by all dates', async () => {
    renderPage();
    await screen.findByRole('button', { name: /Mercado/ });
    fireEvent.click(screen.getByRole('button', { name: 'Cuenta' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ahorro' }));
    await waitFor(() => expect(requests.some((r) => r.get('accountId') === 'acc-2')).toBe(true));
    expect(screen.getByRole('button', { name: 'Cuenta: Ahorro' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Fechas/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Todas las fechas' }));
    await waitFor(() => expect(requests.some((r) => !r.has('from') && r.has('limit'))).toBe(true));
  });

  it('opens the detail on top of the list on a small screen', async () => {
    setWide(false);
    renderPage('/transactions?sinCategoria=1');
    fireEvent.click(await screen.findByRole('button', { name: /PAYPAL/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('1 de 2')).toBeInTheDocument();

    fireEvent.click(await within(dialog).findByRole('button', { name: 'Ocio' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar y ver el siguiente' }));
    expect(await within(dialog).findByText('Kiosco')).toBeInTheDocument();
    expect(await within(dialog).findByText('2 de 2')).toBeInTheDocument();
  });
});
