import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { server } from '../../../test/server';
import { createWrapper } from '../../../test/utils';
import BudgetsPage from '../BudgetsPage';

const BASE = 'http://localhost:3001';
let budget = {
  _id: 'b1',
  name: 'Mensual',
  period: 'monthly',
  isActive: true,
  items: [
    { categoryId: 'bars', amount: 20000 },
    { categoryId: 'fun', amount: 15000 },
  ],
};
const spent: Record<string, number> = { bars: 18650, fun: 3300 };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-14T12:00:00') });
  server.use(
    http.get(`${BASE}/budgets`, () => HttpResponse.json({ data: [budget] })),
    http.get(`${BASE}/categories`, () => HttpResponse.json({ data: [] })),
    http.get(`${BASE}/budgets/b1/progress`, () => {
      const items = budget.items.map(({ categoryId, amount }) => ({
        categoryId,
        categoryName: categoryId === 'bars' ? 'Restaurantes' : 'Ocio',
        budgeted: amount,
        spent: spent[categoryId],
        remaining: amount - (spent[categoryId] ?? 0),
        percentageUsed: ((spent[categoryId] ?? 0) / amount) * 100,
      }));
      return HttpResponse.json({
        data: {
          periodStart: '2027-01-01T00:00:00.000Z',
          periodEnd: '2027-01-31T23:59:59.999Z',
          totalBudgeted: 35000,
          totalSpent: 21950,
          remaining: 13050,
          items,
        },
      });
    }),
    http.patch(`${BASE}/budgets/b1`, async ({ request }) => {
      budget = { ...budget, ...((await request.json()) as Partial<typeof budget>) };
      return HttpResponse.json({ data: budget });
    }),
  );
});
afterEach(() => void vi.useRealTimers());

it('moves budget to the category that is running out', async () => {
  const { Wrapper } = createWrapper(['/budgets']);
  render(<BudgetsPage />, { wrapper: Wrapper });

  expect(await screen.findByText(/quedan de los 350\s€ de enero/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Restaurantes/ })).toHaveAttribute(
    'href',
    '/transactions?categoria=bars&desde=2027-01-01&hasta=2027-01-31',
  );

  await userEvent.click(screen.getByRole('button', { name: /^Pasar 55/ }));
  expect(await screen.findByText(/186,50\s€ de 255\s€/)).toBeInTheDocument();
  expect(budget.items.map((item) => item.amount)).toEqual([25500, 9500]);
  expect(screen.queryByText('Restaurantes no llega a fin de mes')).not.toBeInTheDocument();
});
