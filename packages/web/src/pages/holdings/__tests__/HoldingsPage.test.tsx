import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, expect, it, vi } from 'vitest';
import { server } from '../../../test/server';
import { createWrapper } from '../../../test/utils';
import HoldingsPage from '../HoldingsPage';

const BASE = 'http://localhost:3001';
const etf = {
  _id: 'h1',
  accountId: 'a1',
  assetType: 'etf',
  symbol: 'VWCE',
  quantity: '10.5',
  averageBuyPrice: 10000,
  currentPrice: 11000,
  currency: 'EUR',
  source: 'manual',
  currentValue: 115500,
  totalCost: 105000,
  pnl: 10500,
  pnlPercentage: 10,
};
const noPrice = {
  ...etf,
  _id: 'h2',
  assetType: 'stock',
  symbol: 'ITX',
  currentPrice: undefined,
  currentValue: 0,
  pnl: -105000,
  pnlPercentage: -100,
};
const json = (path: string, data: unknown) =>
  http.get(`${BASE}${path}`, () => HttpResponse.json({ data }));

beforeEach(() => {
  server.use(
    json('/holdings', [etf, noPrice]),
    json('/holdings/portfolio/summary', { totalDividendsYtd: 3240 }),
    json('/holdings/portfolio-summary', { totalDividendsYtd: 3240 }),
    json('/holdings/h1/income', { records: [], totalYtd: 0 }),
    json('/holdings/performance', [
      {
        accountId: 'a1',
        currency: 'EUR',
        since: '2024-01-10T15:30:00.000Z',
        gain: 20500,
        annualReturn: 8.25,
        unpriced: 0,
      },
    ]),
    json('/accounts', [{ _id: 'a1', name: 'Degiro', type: 'investment', currency: 'EUR' }]),
    json('/integrations', []),
  );
});

it('does not count as a loss a holding without price', async () => {
  const { Wrapper } = createWrapper(['/holdings']);
  render(<HoldingsPage />, { wrapper: Wrapper });

  const row = await screen.findByRole('button', { name: /ITX/ });
  expect(row).toHaveTextContent('Sin precio');
  expect(row).not.toHaveTextContent('Pierdes');
  expect(screen.getByText(/Sin contar 1 sin precio/)).toHaveTextContent(/Ganas 105\s€ \(10\s%\)/);
});

it('says what the imported accounts have won', async () => {
  const { Wrapper } = createWrapper(['/holdings']);
  render(<HoldingsPage />, { wrapper: Wrapper });

  const item = (await screen.findByText(/desde el 10 de enero de 2024/)).closest('li');
  expect(item).toHaveTextContent(/Degiro\+8,3\s% al añoGanas 205\s€/);
});

it('edits a holding with a decimal comma', async () => {
  let sent: unknown;
  server.use(
    http.patch(`${BASE}/holdings/h1`, async ({ request }) => {
      sent = await request.json();
      return HttpResponse.json({ data: etf });
    }),
  );
  const { Wrapper } = createWrapper(['/holdings']);
  render(<HoldingsPage />, { wrapper: Wrapper });

  await userEvent.click(await screen.findByRole('button', { name: /VWCE/ }));
  await userEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', { name: 'Editar' }),
  );
  const quantity = await screen.findByLabelText(/Cantidad/);
  await userEvent.clear(quantity);
  await userEvent.type(quantity, '12,5');
  await userEvent.click(screen.getByRole('button', { name: /Guardar/ }));

  await vi.waitFor(() => expect(sent).toMatchObject({ quantity: '12.5' }));
});
