import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import {
  register,
  login,
  completeTwoFactorLogin,
  logout,
  forgotPassword,
  resetPassword,
  getMe,
  type AuthResponse,
  type RegisterData,
  type LoginData,
  type LoginResult,
} from '../api/auth.api';
import i18n from '../lib/i18n';
import { useAuthStore, type SafeUser } from '../stores/authStore';

export function useRegister(): UseMutationResult<AuthResponse, Error, RegisterData> {
  const { setAuth } = useAuthStore();

  return useMutation<AuthResponse, Error, RegisterData>({
    mutationFn: register,
    onSuccess: (data) => setAuth(data.user, data.accessToken), // PublicRoute redirects
  });
}

export function useLogin(
  onRequiresTwoFactor: (tempToken: string) => void,
): UseMutationResult<LoginResult, Error, LoginData> {
  const { setAuth } = useAuthStore();

  return useMutation<LoginResult, Error, LoginData>({
    mutationFn: login,
    onSuccess: (data) => {
      if (data.requiresTwoFactor && data.tempToken) {
        onRequiresTwoFactor(data.tempToken);
        return;
      }
      if (data.user && data.accessToken) {
        setAuth(data.user, data.accessToken); // PublicRoute redirects
        const locale = data.user.preferences?.locale;
        if (locale && locale !== i18n.language) {
          void i18n.changeLanguage(locale);
        }
      }
    },
  });
}

export function useCompleteTwoFactorLogin(): UseMutationResult<
  AuthResponse,
  Error,
  { tempToken: string; totpCode: string }
> {
  const { setAuth } = useAuthStore();

  return useMutation({
    mutationFn: ({ tempToken, totpCode }) => completeTwoFactorLogin(tempToken, totpCode),
    onSuccess: (data) => {
      setAuth(data.user, data.accessToken); // PublicRoute redirects
      const locale = data.user.preferences?.locale;
      if (locale && locale !== i18n.language) {
        void i18n.changeLanguage(locale);
      }
    },
  });
}

export function useLogout(): UseMutationResult<void, Error, void> {
  const { clearAuth } = useAuthStore();
  const queryClient = useQueryClient();

  return useMutation<void, Error, void>({
    mutationFn: logout,
    // Log out locally even if the server call fails
    onSettled: () => {
      clearAuth(); // ProtectedRoute redirects to /login
      // Otherwise the next person to log in would see this user's cached data
      queryClient.clear();
    },
  });
}

export function useForgotPassword(): UseMutationResult<void, Error, string> {
  return useMutation<void, Error, string>({
    mutationFn: forgotPassword,
  });
}

export interface ResetPasswordData {
  token: string;
  newPassword: string;
}

export function useResetPassword(): UseMutationResult<void, Error, ResetPasswordData> {
  return useMutation<void, Error, ResetPasswordData>({
    mutationFn: ({ token, newPassword }) => resetPassword(token, newPassword),
  });
}

// Mantiene el usuario del store sincronizado con el servidor.
// Se ejecuta en AppLayout para que cualquier cambio hecho desde mobile
// (baseCurrency, locale) se refleje en el web sin necesidad de re-login.
export function useMe(): UseQueryResult<SafeUser> {
  const accessToken = useAuthStore((s) => s.accessToken);
  return useQuery({
    queryKey: ['user', 'me'],
    queryFn: async () => {
      const user = await getMe();
      const { accessToken: token } = useAuthStore.getState();
      if (token) {
        useAuthStore.getState().setAuth(user, token);
      }
      const locale = user.preferences?.locale;
      if (locale && locale !== i18n.language) {
        void i18n.changeLanguage(locale);
      }
      return user;
    },
    enabled: !!accessToken,
    staleTime: 1000 * 60 * 5,
    refetchOnWindowFocus: true,
  });
}
