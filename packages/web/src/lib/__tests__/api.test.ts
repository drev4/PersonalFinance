import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { useAuthStore, type SafeUser } from '../../stores/authStore';
import { server } from '../../test/server';
import { apiClient } from '../api';
import { queryClient } from '../queryClient';

const BASE = 'http://localhost:3001';
const user = { id: 'user-1', email: 'test@example.com', name: 'Test' } as SafeUser;

function unauthorized(code: string): Response {
  return HttpResponse.json({ error: { code, message: 'english text' } }, { status: 401 });
}

/** Accepts only the refreshed token. */
function protectedEndpoint(): void {
  server.use(
    http.get(`${BASE}/accounts`, ({ request }) =>
      request.headers.get('Authorization') === 'Bearer fresh'
        ? HttpResponse.json({ data: [] })
        : unauthorized('INVALID_TOKEN'),
    ),
  );
}

beforeEach(() => {
  useAuthStore.setState({ user, accessToken: 'stale', isAuthenticated: true });
  queryClient.clear();
});

describe('apiClient', () => {
  it('reports wrong credentials without trying to refresh the session', async () => {
    let refreshes = 0;
    server.use(
      http.post(`${BASE}/auth/login`, () => unauthorized('INVALID_CREDENTIALS')),
      http.post(`${BASE}/auth/refresh`, () => {
        refreshes += 1;
        return unauthorized('MISSING_REFRESH_TOKEN');
      }),
    );

    await expect(apiClient.post('/auth/login', {})).rejects.toThrow(
      'El correo o la contraseña no son correctos.',
    );
    expect(refreshes).toBe(0);
  });

  it('shares a single refresh between concurrent requests', async () => {
    let refreshes = 0;
    protectedEndpoint();
    server.use(
      http.post(`${BASE}/auth/refresh`, () => {
        refreshes += 1;
        return HttpResponse.json({ data: { accessToken: 'fresh' } });
      }),
    );

    const responses = await Promise.all([
      apiClient.get('/accounts'),
      apiClient.get('/accounts'),
      apiClient.get('/accounts'),
    ]);

    expect(responses.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(refreshes).toBe(1);
    expect(useAuthStore.getState().user).toEqual(user);
  });

  it('ends the session and drops cached data when the refresh is rejected', async () => {
    protectedEndpoint();
    server.use(http.post(`${BASE}/auth/refresh`, () => unauthorized('REFRESH_TOKEN_REVOKED')));
    queryClient.setQueryData(['accounts'], ['private']);

    await expect(apiClient.get('/accounts')).rejects.toThrow();

    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(queryClient.getQueryData(['accounts'])).toBeUndefined();
  });

  it('keeps the session when the refresh fails for lack of connection', async () => {
    protectedEndpoint();
    server.use(http.post(`${BASE}/auth/refresh`, () => HttpResponse.error()));

    await expect(apiClient.get('/accounts')).rejects.toThrow();

    expect(useAuthStore.getState().isAuthenticated).toBe(true);
  });
});
