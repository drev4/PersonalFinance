import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { useAuthStore } from '../../../stores/authStore';
import { server } from '../../../test/server';
import { createWrapper } from '../../../test/utils';
import LoginPage from '../LoginPage';

beforeEach(() => {
  useAuthStore.setState({ user: null, accessToken: null, isAuthenticated: false });
});

describe('LoginPage', () => {
  it('shows validation errors next to the fields', async () => {
    const { Wrapper } = createWrapper(['/login']);
    render(<LoginPage />, { wrapper: Wrapper });

    await userEvent.click(screen.getByRole('button', { name: /iniciar sesión/i }));

    expect(await screen.findByText('El correo electrónico es requerido')).toBeInTheDocument();
    expect(screen.getByText('La contraseña es requerida')).toBeInTheDocument();
  });

  it('explains that the credentials are wrong', async () => {
    server.use(
      http.post('http://localhost:3001/auth/login', () =>
        HttpResponse.json({ error: { code: 'INVALID_CREDENTIALS' } }, { status: 401 }),
      ),
    );
    const { Wrapper } = createWrapper(['/login']);
    render(<LoginPage />, { wrapper: Wrapper });

    await userEvent.type(screen.getByLabelText(/correo electrónico/i), 'ana@example.com');
    await userEvent.type(screen.getByLabelText(/^contraseña/i), 'Password1');
    await userEvent.click(screen.getByRole('button', { name: /iniciar sesión/i }));

    expect(
      await screen.findByText('El correo o la contraseña no son correctos.'),
    ).toBeInTheDocument();
  });
});
