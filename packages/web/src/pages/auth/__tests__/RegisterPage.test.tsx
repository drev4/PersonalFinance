import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import PublicRoute from '../../../routes/PublicRoute';
import { useAuthStore } from '../../../stores/authStore';
import { createWrapper } from '../../../test/utils';
import RegisterPage from '../RegisterPage';

beforeEach(() => {
  useAuthStore.setState({ user: null, accessToken: null, isAuthenticated: false });
});

function renderPage(): void {
  const { Wrapper } = createWrapper(['/register']);
  render(
    <Routes>
      <Route element={<PublicRoute />}>
        <Route path="/register" element={<RegisterPage />} />
      </Route>
      <Route path="/welcome" element={<p>Primer día</p>} />
    </Routes>,
    { wrapper: Wrapper },
  );
}

async function fill(password: string): Promise<void> {
  await userEvent.type(screen.getByLabelText('Nombre'), 'Ana');
  await userEvent.type(screen.getByLabelText('Correo'), 'ana@example.com');
  await userEvent.type(screen.getByLabelText('Contraseña'), password);
  await userEvent.type(screen.getByLabelText('Repite la contraseña'), password);
  await userEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }));
}

describe('RegisterPage', () => {
  it('asks for the uppercase letter the API wants', async () => {
    renderPage();
    await fill('password1');
    expect(
      await screen.findByText('La contraseña debe contener al menos una mayúscula'),
    ).toBeInTheDocument();
  });

  it('starts the session and goes on to the first day', async () => {
    renderPage();
    await fill('Password1');
    expect(await screen.findByText('Primer día')).toBeInTheDocument();
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
  });
});
