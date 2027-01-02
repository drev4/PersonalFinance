import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type React from 'react';
import { useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { server } from '../../../test/server';
import { createWrapper } from '../../../test/utils';
import { CommandPalette } from '../CommandPalette';

const BASE = 'http://localhost:3001';

function Location(): React.ReactElement {
  const { pathname, search } = useLocation();
  return <p data-testid="location">{pathname + search}</p>;
}

const onClose = vi.fn();
function renderPalette(): void {
  const { Wrapper } = createWrapper(['/dashboard']);
  render(
    <>
      <CommandPalette open onClose={onClose} />
      <Location />
    </>,
    { wrapper: Wrapper },
  );
}

beforeEach(() => {
  onClose.mockClear();
  server.use(
    ...['accounts', 'categories', 'holdings', 'goals', 'transactions/recurring'].map((path) =>
      http.get(`${BASE}/${path}`, () => HttpResponse.json({ data: [] })),
    ),
    http.get(`${BASE}/transactions`, ({ request }) => {
      const search = new URL(request.url).searchParams.get('search');
      const data =
        search === 'luz'
          ? [
              {
                _id: 'tx-1',
                type: 'expense',
                amount: 6120,
                currency: 'EUR',
                description: 'Luz de casa',
                date: '2026-12-18T00:00:00.000Z',
                accountId: 'acc-1',
                tags: [],
              },
            ]
          : [];
      return HttpResponse.json({
        data: { data, meta: { page: 1, total: data.length, totalPages: 1 } },
      });
    }),
  );
});

describe('CommandPalette', () => {
  it('moves through the main pages with the keyboard', async () => {
    renderPalette();
    const input = screen.getByRole('combobox', { name: 'Buscar' });
    expect(input).toHaveFocus();
    expect(screen.getByRole('option', { name: /Inicio/ })).toHaveAttribute('aria-selected', 'true');

    await userEvent.keyboard('{ArrowDown}{Enter}');
    expect(screen.getByTestId('location')).toHaveTextContent('/transactions');
    expect(onClose).toHaveBeenCalled();
  });

  it('opens the movement it finds', async () => {
    renderPalette();
    await userEvent.type(screen.getByRole('combobox'), 'luz');
    await userEvent.click(await screen.findByRole('option', { name: /Luz de casa/ }));
    expect(screen.getByTestId('location')).toHaveTextContent('movimiento=tx-1');
  });

  it('says when there is nothing', async () => {
    renderPalette();
    await userEvent.type(screen.getByRole('combobox'), 'zzz');
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Nada coincide con «zzz».'),
    );
  });
});
