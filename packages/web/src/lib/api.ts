import axios, {
  isAxiosError,
  type AxiosInstance,
  type InternalAxiosRequestConfig,
  type AxiosResponse,
  type AxiosError,
} from 'axios';
import { useAuthStore } from '../stores/authStore';
import { getApiErrorCode, getApiErrorMessage } from './apiError';
import { queryClient } from './queryClient';

const BASE_URL = import.meta.env['VITE_API_URL'] ?? 'http://localhost:3001';

export const apiClient: AxiosInstance = axios.create({
  baseURL: BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true,
});

// Request interceptor — attach Bearer token if present
apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig): InternalAxiosRequestConfig => {
    const token = useAuthStore.getState().accessToken;
    if (token) {
      config.headers['Authorization'] = `Bearer ${token}`;
    }
    return config;
  },
);

// Concurrent 401s share one refresh: refresh tokens are single-use, so a second
// call with the same cookie would be treated as token theft.
let pendingRefresh: Promise<string> | null = null;

function refreshAccessToken(): Promise<string> {
  pendingRefresh ??= axios
    .post<{ data: { accessToken: string } }>(
      `${BASE_URL}/auth/refresh`,
      {},
      {
        withCredentials: true,
      },
    )
    .then((response) => {
      const token = response.data.data.accessToken;
      useAuthStore.setState({ accessToken: token });
      return token;
    })
    .finally(() => {
      pendingRefresh = null;
    });
  return pendingRefresh;
}

function endSession(): void {
  useAuthStore.getState().clearAuth(); // ProtectedRoute redirects to /login
  queryClient.clear();
}

function rejectWithReadableMessage(error: AxiosError): Promise<never> {
  error.message = getApiErrorMessage(error);
  return Promise.reject(error);
}

// Response interceptor — handle 401 with token refresh
apiClient.interceptors.response.use(
  (response: AxiosResponse): AxiosResponse => response,
  async (error: AxiosError): Promise<AxiosResponse> => {
    const request = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;

    // A 401 can also mean wrong credentials rather than an expired session
    const canRefresh =
      error.response?.status === 401 &&
      request !== undefined &&
      !request._retry &&
      !request.url?.startsWith('/auth/') &&
      getApiErrorCode(error) !== 'INVALID_PASSWORD';

    if (!canRefresh) return rejectWithReadableMessage(error);

    request._retry = true;
    try {
      await refreshAccessToken();
    } catch (refreshError: unknown) {
      // Only the server can end the session; being offline must not log anyone out
      if (isAxiosError(refreshError) && refreshError.response?.status === 401) endSession();
      return rejectWithReadableMessage(error);
    }
    return apiClient(request); // the request interceptor attaches the new token
  },
);
