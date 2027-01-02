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

    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));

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

    await userEvent.type(screen.getByLabelText('Correo'), 'ana@example.com');
    await userEvent.type(screen.getByLabelText('Contraseña'), 'Password1');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(
      await screen.findByText('El correo o la contraseña no son correctos.'),
    ).toBeInTheDocument();
  });

  it('asks for the code when the account has two steps, and lets go back', async () => {
    server.use(
      http.post('http://localhost:3001/auth/login', () =>
        HttpResponse.json({ data: { requiresTwoFactor: true, tempToken: 'temp-1' } }),
      ),
    );
    const { Wrapper } = createWrapper(['/login']);
    render(<LoginPage />, { wrapper: Wrapper });

    await userEvent.type(screen.getByLabelText('Correo'), 'ana@example.com');
    await userEvent.type(screen.getByLabelText('Contraseña'), 'Password1');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    await userEvent.type(await screen.findByLabelText('Código'), '123');
    await userEvent.click(screen.getByRole('button', { name: 'Verificar' }));
    expect(await screen.findByText('El código debe tener 6 dígitos')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Volver' }));
    expect(screen.getByRole('heading', { name: 'Entra en tu cuenta' })).toBeInTheDocument();
  });

  it('shows and hides the password', async () => {
    const { Wrapper } = createWrapper(['/login']);
    render(<LoginPage />, { wrapper: Wrapper });

    const password = screen.getByLabelText('Contraseña');
    expect(password).toHaveAttribute('type', 'password');
    await userEvent.click(screen.getByRole('button', { name: 'Mostrar la contraseña' }));
    expect(password).toHaveAttribute('type', 'text');
  });
});
