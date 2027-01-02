import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { server } from '../../../test/server';
import { createWrapper } from '../../../test/utils';
import RecurringPage from '../RecurringPage';

const BASE = 'http://localhost:3001';
const calls: string[] = [];

const template = (_id: string, description: string, amount: number, nextDate: string): object => ({
  _id,
  accountId: 'acc-1',
  type: 'expense',
  amount,
  currency: 'EUR',
  description,
  recurring: { frequency: 'monthly', interval: 1, nextDate: `${nextDate}T00:00:00.000Z` },
});

beforeEach(() => {
  calls.length = 0;
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-14T12:00:00') });
  server.use(
    http.get(`${BASE}/accounts`, () =>
      HttpResponse.json({
        data: [{ _id: 'acc-1', name: 'Nómina', type: 'checking', currency: 'EUR', isActive: true }],
      }),
    ),
    http.get(`${BASE}/categories`, () => HttpResponse.json({ data: [] })),
    http.get(`${BASE}/transactions/recurring`, () =>
      HttpResponse.json({
        data: [
          template('r1', 'Luz', 5800, '2027-01-18'),
          template('r2', 'Alquiler', 78000, '2027-02-02'),
        ],
      }),
    ),
    http.get(`${BASE}/transactions`, () =>
      HttpResponse.json({
        data: {
          data: [
            {
              _id: 't1',
              accountId: 'acc-1',
              type: 'expense',
              amount: 78000,
              currency: 'EUR',
              description: 'Alquiler',
              date: '2027-01-02T00:00:00.000Z',
            },
          ],
          meta: { page: 1, total: 1, totalPages: 1 },
        },
      }),
    ),
    http.all(`${BASE}/transactions/recurring/:id`, ({ request, params }) => {
      calls.push(`${request.method} ${String(params['id'])}`);
      return new HttpResponse(null, { status: 204 });
    }),
  );
});
afterEach(() => void vi.useRealTimers());

describe('RecurringPage', () => {
  it('splits the month in what is left to pay and what is paid', async () => {
    const { Wrapper } = createWrapper(['/transactions/recurring']);
    render(<RecurringPage />, { wrapper: Wrapper });
    expect(
      await screen.findByText(/por pagar en enero. Ya has pagado 780\s€ de 838\s€/),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '18: Luz, por pagar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '2: Alquiler, pagado' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Mes siguiente' }));
    expect(screen.getByRole('button', { name: '2: Alquiler, por pagar' })).toBeInTheDocument();
  });

  it('stops a payment without saving the form as well', async () => {
    const { Wrapper } = createWrapper(['/transactions/recurring']);
    render(<RecurringPage />, { wrapper: Wrapper });
    await userEvent.click(await screen.findByRole('button', { name: /^Luz/ }));
    const dialog = within(screen.getByRole('dialog'));
    await userEvent.click(dialog.getByRole('button', { name: 'Dejar de repetir' }));
    await userEvent.click(dialog.getByRole('button', { name: 'Dejar de repetir' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calls).toEqual(['DELETE r1']);
  });
});
