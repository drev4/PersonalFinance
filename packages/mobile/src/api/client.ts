import axios, { isAxiosError, AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import { useAuthStore } from '@/stores/authStore';
import { useConfigStore } from '@/stores/configStore';

// Tells the API to hand refresh tokens over in the body instead of in a cookie
const MOBILE_HEADERS = { 'Content-Type': 'application/json', 'X-Client-Type': 'mobile' };
const TIMEOUT_MS = 10_000;

const ERROR_MESSAGES: Record<string, string> = {
  INVALID_CREDENTIALS: 'El correo o la contraseña no son correctos.',
  EMAIL_ALREADY_EXISTS: 'Ya existe una cuenta con ese correo electrónico.',
  INVALID_PASSWORD: 'La contraseña actual no es correcta.',
  INVALID_TOTP: 'El código no es correcto o ha caducado.',
  INVALID_TEMP_TOKEN: 'La verificación ha caducado. Vuelve a iniciar sesión.',
  INVALID_IMAGE: 'El archivo no es una imagen válida.',
  RATES_UNAVAILABLE: 'Los tipos de cambio no están disponibles en este momento.',
  RATE_LIMIT_EXCEEDED: 'Demasiados intentos. Espera unos minutos y vuelve a probar.',
  VALIDATION_ERROR: 'Revisa los datos introducidos.',
};

type ApiErrorBody = { error?: { code?: string } } | undefined;

function getErrorCode(error: AxiosError): string {
  return (error.response?.data as ApiErrorBody)?.error?.code ?? '';
}

function getErrorMessage(error: AxiosError): string {
  if (!error.response) return 'No se pudo conectar con el servidor.';
  return (
    ERROR_MESSAGES[getErrorCode(error)] ?? 'No se pudo completar la operación. Inténtalo de nuevo.'
  );
}

const client: AxiosInstance = axios.create({ timeout: TIMEOUT_MS, headers: MOBILE_HEADERS });

// Read on every request: the URL can be changed in settings and is restored at startup
client.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  config.baseURL = useConfigStore.getState().apiUrl;
  const { accessToken } = useAuthStore.getState();
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

// Refresh tokens are single-use, so concurrent 401s must share one refresh
let pendingRefresh: Promise<void> | null = null;

async function refreshTokens(refreshToken: string): Promise<void> {
  const response = await axios.post<{ data: { accessToken: string; refreshToken: string } }>(
    `${useConfigStore.getState().apiUrl}/auth/refresh`,
    { refreshToken },
    { timeout: TIMEOUT_MS, headers: MOBILE_HEADERS },
  );
  const tokens = response.data.data;
  await useAuthStore.getState().setTokens(tokens.accessToken, tokens.refreshToken);
}

client.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const request = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    const { refreshToken, clearAuth } = useAuthStore.getState();

    // A 401 can also mean wrong credentials rather than an expired session
    const isSessionExpired =
      error.response?.status === 401 &&
      request !== undefined &&
      !request._retry &&
      !request.url?.startsWith('/auth/') &&
      getErrorCode(error) !== 'INVALID_PASSWORD';

    if (isSessionExpired && !refreshToken) {
      await clearAuth();
    } else if (isSessionExpired && refreshToken) {
      request._retry = true;
      try {
        pendingRefresh ??= refreshTokens(refreshToken).finally(() => {
          pendingRefresh = null;
        });
        await pendingRefresh;
        return client(request);
      } catch (refreshError) {
        // Losing the connection must not log anyone out
        if (isAxiosError(refreshError) && refreshError.response?.status === 401) {
          await clearAuth();
        }
      }
    }

    error.message = getErrorMessage(error);
    return Promise.reject(error);
  },
);

export default client;
