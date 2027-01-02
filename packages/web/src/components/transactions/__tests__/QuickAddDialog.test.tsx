import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { useUiStore } from '../../../stores/uiStore';
import { server } from '../../../test/server';
import { createWrapper } from '../../../test/utils';
import { QuickAddDialog } from '../QuickAddDialog';

const BASE = 'http://localhost:3001';

const account = { type: 'checking', currency: 'EUR', currentBalance: 0, isActive: true };

let sent: Record<string, unknown> | undefined;

beforeEach(() => {
  sent = undefined;
  server.use(
    http.get(`${BASE}/accounts`, () =>
      HttpResponse.json({
        data: [
          { ...account, _id: 'acc-1', name: 'Nómina' },
          { ...account, _id: 'acc-2', name: 'Ahorro' },
        ],
      }),
    ),
    http.get(`${BASE}/categories`, () =>
      HttpResponse.json({
        data: [
          {
            _id: 'food',
            name: 'Comida',
            type: 'expense',
            isActive: true,
            children: [{ _id: 'market', name: 'Supermercado', type: 'expense', isActive: true }],
          },
        ],
      }),
    ),
    http.get(`${BASE}/budgets`, () => HttpResponse.json({ data: [] })),
    http.post(`${BASE}/transactions`, async ({ request }) => {
      sent = (await request.json()) as Record<string, unknown>;
      return HttpResponse.json({ data: { _id: 'new' } });
    }),
  );
  const { Wrapper } = createWrapper();
  render(<QuickAddDialog />, { wrapper: Wrapper });
  useUiStore.getState().openAdd();
});

describe('QuickAddDialog', () => {
  it('saves an expense with just an amount and a category', async () => {
    fireEvent.click(await screen.findByRole('button', { name: 'Supermercado' }));
    fireEvent.change(screen.getByLabelText('Importe'), { target: { value: '24.80' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Guardar gasto' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(sent).toMatchObject({
      type: 'expense',
      amount: 2480,
      categoryId: 'market',
      description: 'Supermercado',
      accountId: 'acc-1',
    });
  });

  it('asks for the amount instead of saving without it', async () => {
    await screen.findByRole('button', { name: 'Nómina' });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar gasto' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Escribe el importe.');
    expect(sent).toBeUndefined();
  });
});
