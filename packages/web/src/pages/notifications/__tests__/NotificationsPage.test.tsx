import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { NotificationBell } from '../../../components/notifications/NotificationBell';
import { server } from '../../../test/server';
import { createWrapper } from '../../../test/utils';
import type { AppNotification } from '../../../types/api';
import NotificationsPage from '../NotificationsPage';

const BASE = 'http://localhost:3001';
let notices: AppNotification[];

function notice(id: string, values: Partial<AppNotification> = {}): AppNotification {
  return {
    _id: id,
    userId: 'u1',
    type: 'budget_warning',
    title: `Aviso ${id}`,
    message: 'Mensual — Ocio: 93% usado',
    isRead: false,
    createdAt: new Date().toISOString(),
    ...values,
  };
}

/** Same paging as the API; unlike other lists, this one is not wrapped in a second `data` */
beforeEach(() => {
  notices = [notice('uno'), notice('dos', { isRead: true })];
  server.use(
    http.get(`${BASE}/notifications`, ({ request }) => {
      const params = new URL(request.url).searchParams;
      const page = Number(params.get('page'));
      const limit = Number(params.get('limit'));
      const found = notices.filter((n) => params.get('unreadOnly') !== 'true' || !n.isRead);
      return HttpResponse.json({
        data: found.slice((page - 1) * limit, page * limit),
        meta: { page, limit, total: found.length, totalPages: Math.ceil(found.length / limit) },
      });
    }),
    http.get(`${BASE}/notifications/unread-count`, () =>
      HttpResponse.json({ count: notices.filter((n) => !n.isRead).length }),
    ),
    http.patch(`${BASE}/notifications/read-all`, () => {
      notices = notices.map((n) => ({ ...n, isRead: true }));
      return new HttpResponse(null, { status: 204 });
    }),
    http.patch(`${BASE}/notifications/:id/read`, ({ params }) => {
      notices = notices.map((n) => (n._id === params['id'] ? { ...n, isRead: true } : n));
      return new HttpResponse(null, { status: 204 });
    }),
    http.delete(`${BASE}/notifications/read`, () => {
      notices = notices.filter((n) => !n.isRead);
      return HttpResponse.json({ deleted: 1 });
    }),
  );
});

describe('NotificationsPage', () => {
  it('marks one as read without leaving the page', async () => {
    const { Wrapper } = createWrapper();
    render(<NotificationsPage />, { wrapper: Wrapper });

    expect(await screen.findByText('aviso sin leer')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Sin leer · .*Hoy/ })).toHaveAttribute(
      'href',
      '/budgets',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Marcar como leído: Aviso uno' }));

    expect(await screen.findByText('Al día')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Sin leer' }));
    expect(await screen.findByText('No tienes avisos sin leer.')).toBeInTheDocument();
  });

  it('asks before deleting the ones already read', async () => {
    const { Wrapper } = createWrapper();
    render(<NotificationsPage />, { wrapper: Wrapper });

    await userEvent.click(await screen.findByRole('button', { name: 'Eliminar los leídos' }));
    expect(notices).toHaveLength(2);
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Eliminar los leídos' }),
    );

    await waitFor(() => expect(screen.queryByText('Aviso dos')).not.toBeInTheDocument());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Aviso uno')).toBeInTheDocument();
  });

  it('goes back when the page it was on is left empty', async () => {
    notices = Array.from({ length: 11 }, (_, i) => notice(`n${i}`));
    const { Wrapper } = createWrapper();
    render(<NotificationsPage />, { wrapper: Wrapper });

    await userEvent.click(await screen.findByRole('button', { name: 'Sin leer' }));
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    await userEvent.click(
      await screen.findByRole('button', { name: 'Marcar como leído: Aviso n10' }),
    );

    expect(await screen.findByText('Aviso n0')).toBeInTheDocument();
    expect(screen.queryByText(/Página/)).not.toBeInTheDocument();
  });

  it('says when there are none', async () => {
    notices = [];
    const { Wrapper } = createWrapper();
    render(<NotificationsPage />, { wrapper: Wrapper });

    expect(await screen.findByText('No tienes avisos')).toBeInTheDocument();
  });
});

describe('NotificationBell', () => {
  it('shows what is left to read and marks as read what is opened', async () => {
    const { Wrapper } = createWrapper();
    render(<NotificationBell />, { wrapper: Wrapper });

    await userEvent.click(await screen.findByRole('button', { name: '1 aviso sin leer' }));
    const panel = await screen.findByRole('dialog', { name: 'Avisos' });
    const row = await within(panel).findByRole('link', { name: /Aviso uno.*Ajustar/ });
    expect(within(panel).queryByText('Aviso dos')).not.toBeInTheDocument();
    await userEvent.click(row);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(notices.every((n) => n.isRead)).toBe(true));
  });

  it('marks them all as read', async () => {
    notices.push(notice('tres'));
    const { Wrapper } = createWrapper();
    render(<NotificationBell />, { wrapper: Wrapper });

    await userEvent.click(await screen.findByRole('button', { name: '2 avisos sin leer' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Marcar todos como leídos' }));

    expect(await screen.findByText('No tienes avisos sin leer.')).toBeInTheDocument();
  });
});
