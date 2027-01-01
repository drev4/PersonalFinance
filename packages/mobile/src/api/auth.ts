import { useMutation, useQueryClient } from '@tanstack/react-query';
import client from './client';
import { useAuthStore } from '@/stores/authStore';

interface LoginRequest {
  email: string;
  password: string;
}

interface LoginResponse {
  user: {
    id: string;
    email: string;
    name: string;
    baseCurrency?: string;
    role?: string;
    emailVerified?: boolean;
    twoFactorEnabled?: boolean;
    preferences?: Record<string, unknown>;
    createdAt?: string;
    updatedAt?: string;
    lastLoginAt?: string;
  };
  accessToken: string;
  refreshToken: string;
}

/** With two-factor authentication on, the password only earns a short-lived token. */
interface TwoFactorChallenge {
  requiresTwoFactor: true;
  tempToken: string;
}

interface RegisterRequest {
  email: string;
  password: string;
  name: string;
}

function useStartSession() {
  const { setUser, setTokens, setBiometricPassed } = useAuthStore();
  const queryClient = useQueryClient();

  return async ({ user, accessToken, refreshToken }: LoginResponse) => {
    setUser(user);
    await setTokens(accessToken, refreshToken);
    setBiometricPassed(true);
    queryClient.invalidateQueries();
  };
}

export const useLogin = (onTwoFactorRequired: (tempToken: string) => void) => {
  const startSession = useStartSession();

  return useMutation({
    mutationFn: async (data: LoginRequest) => {
      const response = await client.post<{ data: LoginResponse | TwoFactorChallenge }>(
        '/auth/login',
        data,
      );
      return response.data.data;
    },
    onSuccess: async (data) => {
      if ('requiresTwoFactor' in data) onTwoFactorRequired(data.tempToken);
      else await startSession(data);
    },
  });
};

export const useTwoFactorLogin = () => {
  const startSession = useStartSession();

  return useMutation({
    mutationFn: async (data: { tempToken: string; totpCode: string }) => {
      const response = await client.post<{ data: LoginResponse }>('/auth/2fa-login', data);
      return response.data.data;
    },
    onSuccess: startSession,
  });
};

export const useRegister = () => {
  const { setUser, setTokens } = useAuthStore();

  return useMutation({
    mutationFn: async (data: RegisterRequest) => {
      const response = await client.post<{ data: LoginResponse }>('/auth/register', data);
      return response.data.data;
    },
    onSuccess: async (data) => {
      const { user, accessToken, refreshToken } = data;
      setUser(user);
      await setTokens(accessToken, refreshToken);
    },
  });
};

export const useLogout = () => {
  const { clearAuth } = useAuthStore();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const { refreshToken } = useAuthStore.getState();
      await client.post('/auth/logout', { refreshToken });
    },
    onSuccess: async () => {
      queryClient.clear();
      await clearAuth();
    },
    onError: async () => {
      queryClient.clear();
      await clearAuth();
    },
  });
};
