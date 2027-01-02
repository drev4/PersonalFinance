import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { server } from '../../../test/server';
import { createWrapper } from '../../../test/utils';
import AccountDetailPage from '../AccountDetailPage';
import AccountsPage from '../AccountsPage';

const BASE = 'http://localhost:3001';
const savings = {
  _id: 'savings',
  name: 'Ahorro',
  type: 'savings',
  currency: 'EUR',
  currentBalance: 1230000,
  includedInNetWorth: true,
  isActive: true,
  updatedAt: '2027-01-14T09:00:00.000Z',
};
const cash = {
  ...savings,
  _id: 'cash',
  name: 'Efectivo',
  type: 'cash',
  currentBalance: 18500,
  updatedAt: '2027-01-10T09:00:00.000Z',
};
const json = (path: string, data: unknown) =>
  http.get(`${BASE}${path}`, () => HttpResponse.json({ data }));

let accounts = [savings, cash];

beforeEach(() => {
  accounts = [savings, cash];
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-14T12:00:00') });
  server.use(
    http.get(`${BASE}/accounts`, () => HttpResponse.json({ data: accounts })),
    json('/accounts/cash', cash),
    json('/accounts/net-worth', {
      total: 1206200,
      assets: 1248500,
      liabilities: 42300,
      breakdown: {},
      currency: 'EUR',
    }),
    json('/dashboard/net-worth/history', [{ date: '2026-07-15T00:00:00.000Z', total: 992200 }]),
    json('/debts', [
      {
        _id: 'card',
        name: 'Tarjeta',
        type: 'credit_card',
        currency: 'EUR',
        currentBalance: 42300,
        nextPaymentDate: '2027-01-31',
        isActive: true,
        isPaidOff: false,
      },
    ]),
    json('/goals', [
      { _id: 'g', linkedAccountId: 'savings', currentAmount: 1030000, isActive: true },
    ]),
    json('/holdings', []),
    json('/categories', []),
    http.get(`${BASE}/transactions`, () =>
      HttpResponse.json({ data: { data: [], total: 0, page: 1, limit: 20, totalPages: 0 } }),
    ),
    http.delete(`${BASE}/accounts/cash`, () => {
      accounts = [savings];
      return new HttpResponse(null, { status: 204 });
    }),
  );
});
afterEach(() => void vi.useRealTimers());

function renderPages(path: string): void {
  const { Wrapper } = createWrapper([path]);
  render(
    <Routes>
      <Route path="/accounts" element={<AccountsPage />} />
      <Route path="/accounts/:id" element={<AccountDetailPage />} />
    </Routes>,
    { wrapper: Wrapper },
  );
}

it('sums up what you have and owe, and how it has changed', async () => {
  renderPages('/accounts');

  expect(await screen.findByText(/2\.?140\s€ más que hace seis meses/)).toBeInTheDocument();
  expect(screen.getByRole('img', { name: /Julio, 9\.?922\s€\. Enero, 12\.?062\s€/ })).toBeVisible();
  expect(screen.getByRole('link', { name: /Ahorro/ })).toHaveTextContent(
    /10\.?300\s€ reservados para metas/,
  );
  expect(screen.getByRole('link', { name: /Efectivo/ })).toHaveTextContent(
    'Actualizado el 10 de enero',
  );
  expect(screen.getByRole('link', { name: /Tarjeta/ })).toHaveTextContent('Se paga el 31 de enero');
});

it('archives an account from its page', async () => {
  renderPages('/accounts/cash');

  await userEvent.click((await screen.findAllByRole('button', { name: 'Editar' }))[0]!);
  await userEvent.click(await screen.findByRole('button', { name: 'Archivar' }));
  expect(await screen.findByText('¿Archivar «Efectivo»?')).toBeInTheDocument();
  await userEvent.click(screen.getAllByRole('button', { name: 'Archivar' }).at(-1)!);

  expect(await screen.findByText('Lo que tienes')).toBeInTheDocument();
  await vi.waitFor(() => expect(screen.queryByText('Efectivo')).not.toBeInTheDocument());
});
