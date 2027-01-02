import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { useAuthStore, type SafeUser } from '../../../stores/authStore';
import { server } from '../../../test/server';
import { createWrapper } from '../../../test/utils';
import WelcomePage from '../WelcomePage';

const BASE = 'http://localhost:3001';
let accounts: unknown[];
let posted: { path: string; body: Record<string, unknown> }[];
let failingPayment: string | null;

beforeEach(() => {
  accounts = [];
  posted = [];
  failingPayment = null;
  useAuthStore.setState({
    user: { id: 'u', name: 'Ana', email: 'a@b.c', baseCurrency: 'EUR' } as SafeUser,
    accessToken: 't',
    isAuthenticated: true,
  });
  const record = (path: string): ReturnType<typeof http.post> =>
    http.post(`${BASE}/${path}`, async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      if (body.description === failingPayment) return new HttpResponse(null, { status: 500 });
      posted.push({ path, body });
      if (path === 'accounts') accounts = [{ _id: 'acc-1' }];
      return HttpResponse.json({ data: { _id: 'acc-1' } });
    });
  server.use(
    http.get(`${BASE}/accounts`, () => HttpResponse.json({ data: accounts })),
    http.get(`${BASE}/categories`, () => HttpResponse.json({ data: [] })),
    record('accounts'),
    record('transactions/recurring'),
    record('goals'),
  );
});

function renderPage(): void {
  const { Wrapper } = createWrapper(['/welcome']);
  render(
    <Routes>
      <Route path="/welcome" element={<WelcomePage />} />
      <Route path="/dashboard" element={<p>Inicio</p>} />
    </Routes>,
    { wrapper: Wrapper },
  );
}
const click = (name: string): Promise<void> =>
  userEvent.click(screen.getByRole('button', { name }));

async function fillFirstSteps(): Promise<void> {
  await userEvent.type(await screen.findByLabelText('Ingresos al mes'), '2850');
  await userEvent.type(screen.getByLabelText('¿Cuánto hay ahora?'), '1200,50');
  await click('Continuar');
  await click('Alquiler o hipoteca');
  await click('Luz');
  await userEvent.type(screen.getByLabelText('Alquiler'), '780');
  await userEvent.type(screen.getByLabelText('Luz'), '58');
}

describe('WelcomePage', () => {
  it('works out the month as it is filled in and saves it at the end', async () => {
    renderPage();
    await fillFirstSteps();
    expect(screen.getByRole('complementary')).toHaveTextContent(/2\.012/);
    await click('Continuar');
    await userEvent.type(screen.getByLabelText('Al mes'), '150');
    expect(screen.getByRole('complementary')).toHaveTextContent(/1\.862/);
    expect(posted).toEqual([]);
    await click('Terminar');

    expect(await screen.findByText('Inicio')).toBeInTheDocument();
    expect(posted.map(({ path, body }) => [path, body.name ?? body.description])).toEqual([
      ['accounts', 'Cuenta principal'],
      ['transactions/recurring', 'Ingresos del mes'],
      ['transactions/recurring', 'Alquiler o hipoteca'],
      ['transactions/recurring', 'Luz'],
      ['goals', 'Colchón para imprevistos'],
    ]);
    expect(posted[0]?.body).toMatchObject({ initialBalance: 120050, currency: 'EUR' });
    expect(posted[4]?.body).toMatchObject({ targetAmount: 180000 });
  });

  it('does not go on with a payment without an amount', async () => {
    renderPage();
    await screen.findByLabelText('Ingresos al mes');
    await click('Continuar');
    await click('Gas');
    await click('Continuar');
    expect(screen.getByRole('alert')).toHaveTextContent('Completa los pagos marcados');
    await click('Gas');
    await click('Continuar');
    expect(screen.getByText('Paso 3 de 3')).toBeInTheDocument();
  });

  it('does not repeat what was saved before a failure', async () => {
    failingPayment = 'Luz';
    renderPage();
    await fillFirstSteps();
    await click('Continuar');
    await click('Terminar');
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo guardar todo');
    expect(screen.queryByRole('button', { name: 'Atrás' })).not.toBeInTheDocument();

    failingPayment = null;
    await click('Terminar');
    expect(await screen.findByText('Inicio')).toBeInTheDocument();
    expect(posted.map((p) => p.body.description ?? p.path)).toEqual([
      'accounts',
      'Ingresos del mes',
      'Alquiler o hipoteca',
      'Luz',
    ]);
  });

  it('is only for whoever has no accounts', async () => {
    accounts = [{ _id: 'acc-9' }];
    renderPage();
    expect(await screen.findByText('Inicio')).toBeInTheDocument();
  });
});
