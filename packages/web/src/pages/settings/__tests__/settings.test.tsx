import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type React from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { useAuthStore, type SafeUser } from '../../../stores/authStore';
import { useUiStore } from '../../../stores/uiStore';
import { server } from '../../../test/server';
import { createWrapper } from '../../../test/utils';
import CategoriesPage from '../CategoriesPage';
import CategoryRulesPage from '../CategoryRulesPage';
import IntegrationsPage from '../IntegrationsPage';
import ProfilePage from '../ProfilePage';
import SecurityPage from '../SecurityPage';
import SettingsPage from '../SettingsPage';

const BASE = 'http://localhost:3001';
const user = {
  id: 'u',
  name: 'Ana Ruiz',
  email: 'ana@example.com',
  baseCurrency: 'EUR',
  twoFactorEnabled: false,
  preferences: { locale: 'es', theme: 'light', dashboardWidgets: [] },
} as unknown as SafeUser;
const category = (id: string, name: string, extra = {}): object => ({
  _id: id,
  name,
  type: 'expense',
  color: '#4CAF50',
  icon: 'Home',
  isActive: true,
  isDefault: false,
  children: [],
  ...extra,
});
const rule = {
  _id: 'rule-1',
  categoryId: 'home',
  keywords: ['ikea', 'leroy'],
  priority: 0,
  isActive: true,
};

let sent: { method: string; path: string; body: unknown }[];

beforeEach(() => {
  sent = [];
  useAuthStore.setState({ user, accessToken: 't', isAuthenticated: true });
  useUiStore.setState({ loginNotice: null });
  const record = async ({ request }: { request: Request }): Promise<Response> => {
    const text = await request.text();
    const body: unknown = text ? JSON.parse(text) : undefined;
    const path = new URL(request.url).pathname;
    sent.push({ method: request.method, path, body });
    return path === '/users/me'
      ? HttpResponse.json({ data: { user: { ...user, ...(body as object) } } })
      : HttpResponse.json({ data: {} });
  };
  server.use(
    http.get(`${BASE}/categories`, () =>
      HttpResponse.json({
        data: [
          category('home', 'Hogar', {
            children: [category('sofa', 'Muebles', { parentId: 'home' })],
          }),
          category('food', 'Comida', { isDefault: true }),
        ],
      }),
    ),
    http.get(`${BASE}/category-rules`, () => HttpResponse.json({ data: [rule] })),
    http.get(`${BASE}/integrations`, () =>
      HttpResponse.json({
        data: [{ provider: 'binance', connected: true, lastSyncStatus: 'success' }],
      }),
    ),
    http.post(`${BASE}/*`, record),
    http.patch(`${BASE}/*`, record),
    http.delete(`${BASE}/*`, record),
  );
});

function renderPage(page: React.ReactElement): void {
  const { Wrapper } = createWrapper(['/settings']);
  render(page, { wrapper: Wrapper });
}
const click = async (name: string | RegExp): Promise<void> =>
  userEvent.click(await screen.findByRole('button', { name }));

describe('SettingsPage', () => {
  it('sums up what is behind each row', async () => {
    renderPage(<SettingsPage />);
    expect(await screen.findByText('3 de gasto, 0 de ingreso')).toBeInTheDocument();
    expect(await screen.findByText('2 comercios se clasifican solos')).toBeInTheDocument();
    expect(await screen.findByText('Binance, conectado')).toBeInTheDocument();
  });

  it('keeps the language in the account', async () => {
    renderPage(<SettingsPage />);
    await click('Español');
    await waitFor(() =>
      expect(sent).toEqual([
        { method: 'PATCH', path: '/users/me', body: { preferences: { locale: 'es' } } },
      ]),
    );
  });
});

describe('ProfilePage', () => {
  it('saves the name and the currency', async () => {
    renderPage(<ProfilePage />);
    await userEvent.clear(screen.getByLabelText('Nombre'));
    await userEvent.type(screen.getByLabelText('Nombre'), 'Ana');
    await userEvent.selectOptions(screen.getByLabelText('Moneda'), 'MXN');
    await click('Guardar');
    expect(await screen.findByText('Guardado')).toBeInTheDocument();
    expect(sent[0]?.body).toEqual({ name: 'Ana', baseCurrency: 'MXN' });
  });
});

describe('SecurityPage', () => {
  it('ends the session when the password changes', async () => {
    renderPage(<SecurityPage />);
    await userEvent.type(screen.getByLabelText('Contraseña actual'), 'Antigua123');
    await userEvent.type(screen.getByLabelText('Contraseña nueva'), 'Nueva12345');
    await userEvent.type(screen.getByLabelText('Repite la contraseña nueva'), 'Nueva12345');
    await click('Cambiar contraseña');
    await waitFor(() => expect(useAuthStore.getState().isAuthenticated).toBe(false));
    expect(useUiStore.getState().loginNotice).toMatch('Contraseña cambiada');
  });

  it('turns on the second step with the code of the app', async () => {
    server.use(
      http.post(`${BASE}/users/me/2fa/setup`, () =>
        HttpResponse.json({ data: { secret: 'ABC123', otpauthUri: 'otpauth://totp/x' } }),
      ),
    );
    renderPage(<SecurityPage />);
    await click('Activar');
    expect(await screen.findByText('ABC123')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/Código de 6 dígitos/), '123456');
    await click('Activar');
    await click('Desactivar');
    expect(useAuthStore.getState().user?.twoFactorEnabled).toBe(true);
    expect(screen.getByLabelText(/Escribe tu contraseña/)).toBeInTheDocument();
  });
});

describe('CategoriesPage', () => {
  it('adds a subcategory to the one chosen', async () => {
    renderPage(<CategoriesPage />);
    await click('Añadir subcategoría a Hogar');
    await userEvent.type(screen.getByLabelText('Nombre'), 'Jardín');
    await click('Guardar');
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({
      method: 'POST',
      path: '/categories',
      body: { name: 'Jardín', type: 'expense', parentId: 'home' },
    });
  });

  it('explains why one cannot be deleted', async () => {
    server.use(
      http.delete(`${BASE}/categories/sofa`, () =>
        HttpResponse.json({ error: { code: 'CATEGORY_HAS_TRANSACTIONS' } }, { status: 409 }),
      ),
    );
    renderPage(<CategoriesPage />);
    await click('Editar Muebles');
    await click('Eliminar');
    await userEvent.click(
      within(screen.getByRole('dialog', { name: /¿Eliminar/ })).getByRole('button', {
        name: 'Eliminar',
      }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('tiene transacciones asociadas');
  });

  it('does not offer to delete the ones every account starts with', async () => {
    renderPage(<CategoriesPage />);
    await click(/^Comida/);
    expect(screen.queryByRole('button', { name: 'Eliminar' })).not.toBeInTheDocument();
  });
});

describe('CategoryRulesPage', () => {
  it('creates a rule with several words', async () => {
    renderPage(<CategoryRulesPage />);
    await userEvent.click((await screen.findAllByRole('button', { name: 'Nueva regla' }))[0]!);
    await userEvent.type(screen.getByLabelText('Si el movimiento dice'), 'Mercadona,lidl{Enter}');
    await userEvent.selectOptions(screen.getByLabelText('Ponle la categoría'), 'food');
    await click('Guardar');
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.body).toEqual({
      categoryId: 'food',
      keywords: ['mercadona', 'lidl'],
      priority: 0,
    });
  });

  it('pauses one without opening it', async () => {
    renderPage(<CategoryRulesPage />);
    await userEvent.click(await screen.findByRole('switch', { name: /Hogar: ikea/ }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ method: 'PATCH', body: { isActive: false } });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('IntegrationsPage', () => {
  it('asks before disconnecting', async () => {
    renderPage(<IntegrationsPage />);
    await click('Desconectar');
    expect(sent).toEqual([]);
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Desconectar' }),
    );
    await waitFor(() => expect(sent[0]).toMatchObject({ method: 'DELETE' }));
  });
});
