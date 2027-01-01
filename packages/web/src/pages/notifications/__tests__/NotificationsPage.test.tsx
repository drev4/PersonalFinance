import { render, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { server } from '../../../test/server';
import { createWrapper } from '../../../test/utils';
import NotificationsPage from '../NotificationsPage';

describe('NotificationsPage', () => {
  it('renders the page the API returns', async () => {
    // Unlike other lists, this one is not wrapped in a second `data`
    server.use(
      http.get('http://localhost:3001/notifications', () =>
        HttpResponse.json({
          data: [
            {
              _id: 'n1',
              type: 'budget_alert',
              title: 'Presupuesto superado',
              message: 'Has superado el presupuesto de Ocio',
              isRead: false,
              createdAt: '2026-05-01T10:00:00Z',
            },
          ],
          meta: { page: 1, total: 11, totalPages: 2 },
        }),
      ),
    );
    const { Wrapper } = createWrapper();
    render(<NotificationsPage />, { wrapper: Wrapper });

    expect(await screen.findByText('Presupuesto superado')).toBeInTheDocument();
    expect(screen.getByText('Página 1 de 2')).toBeInTheDocument();
  });
});
