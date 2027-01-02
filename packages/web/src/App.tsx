import { QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { lazy, Suspense, useEffect } from 'react';
import type React from 'react';
import {
  createBrowserRouter,
  createRoutesFromElements,
  Navigate,
  Route,
  RouterProvider,
} from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { RouteErrorBoundary } from './components/RouteErrorBoundary';
import { SkipLink } from './components/ui/skip-link';
import { queryClient } from './lib/queryClient';
import ProtectedRoute from './routes/ProtectedRoute';
import PublicRoute from './routes/PublicRoute';
import { useAuthStore } from './stores/authStore';
import { useThemeStore } from './stores/themeStore';

// Lazy-loaded pages for code splitting
const LoginPage = lazy(() => import('./pages/auth/LoginPage'));
const RegisterPage = lazy(() => import('./pages/auth/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('./pages/auth/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/auth/ResetPasswordPage'));
const VerifyEmailPage = lazy(() => import('./pages/auth/VerifyEmailPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const AccountsPage = lazy(() => import('./pages/accounts/AccountsPage'));
const AccountDetailPage = lazy(() => import('./pages/accounts/AccountDetailPage'));
const TransactionsPage = lazy(() => import('./pages/transactions/TransactionsPage'));
const BudgetsPage = lazy(() => import('./pages/budgets/BudgetsPage'));
const GoalsPage = lazy(() => import('./pages/goals/GoalsPage'));
const HoldingsPage = lazy(() => import('./pages/holdings/HoldingsPage'));
const SettingsPage = lazy(() => import('./pages/settings/SettingsPage'));
const IntegrationsPage = lazy(() => import('./pages/settings/IntegrationsPage'));
const ProfilePage = lazy(() => import('./pages/settings/ProfilePage'));
const SecurityPage = lazy(() => import('./pages/settings/SecurityPage'));
const CategoryRulesPage = lazy(() => import('./pages/settings/CategoryRulesPage'));
const CategoriesPage = lazy(() => import('./pages/settings/CategoriesPage'));
const RecurringPage = lazy(() => import('./pages/transactions/RecurringPage'));
const CalendarPage = lazy(() => import('./pages/transactions/CalendarPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));
const AppLayout = lazy(() => import('./components/layout/AppLayout'));
const SimulatorsPage = lazy(() => import('./pages/simulators/SimulatorsPage'));
const MortgagePage = lazy(() => import('./pages/simulators/MortgagePage'));
const LoanPage = lazy(() => import('./pages/simulators/LoanPage'));
const InvestmentPage = lazy(() => import('./pages/simulators/InvestmentPage'));
const EarlyRepaymentPage = lazy(() => import('./pages/simulators/EarlyRepaymentPage'));
const RetirementPage = lazy(() => import('./pages/simulators/RetirementPage'));
const SavedSimulationsPage = lazy(() => import('./pages/simulators/SavedSimulationsPage'));
const NotificationsPage = lazy(() => import('./pages/notifications/NotificationsPage'));
const ReportsPage = lazy(() => import('./pages/reports/ReportsPage'));
const DebtsPage = lazy(() => import('./pages/debts/DebtsPage'));

// Syncs user server preference → local themeStore on login,
// and applies the `dark` class to <html> whenever the theme changes.
function ThemeSync(): null {
  const theme = useThemeStore((s) => s.theme);
  const setTheme = useThemeStore((s) => s.setTheme);
  const serverTheme = useAuthStore((s) => s.user?.preferences?.theme);

  useEffect(() => {
    // "Like the system" is this browser's own choice: the account cannot store it
    if (serverTheme && useThemeStore.getState().theme !== 'system') setTheme(serverTheme);
  }, [serverTheme, setTheme]);

  useEffect(() => {
    const system = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = (): void => {
      const isDark = theme === 'dark' || (theme === 'system' && system.matches);
      document.documentElement.classList.toggle('dark', isDark);
    };
    apply();
    system.addEventListener('change', apply);
    return () => system.removeEventListener('change', apply);
  }, [theme]);

  return null;
}

function PageLoader(): React.ReactElement {
  return (
    <div
      className="flex min-h-screen items-center justify-center bg-ground"
      aria-label="Cargando página"
      role="status"
    >
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-accent border-t-transparent" />
    </div>
  );
}

// A data router, because `errorElement` is ignored by <BrowserRouter>
const router = createBrowserRouter(
  createRoutesFromElements(
    <Route errorElement={<RouteErrorBoundary />}>
      {/* Rutas publicas — redirigen a /dashboard si ya autenticado */}
      <Route element={<PublicRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
      </Route>

      {/* Verificacion de email — publica sin restriccion */}
      <Route path="/verify-email" element={<VerifyEmailPage />} />

      {/* Rutas protegidas con AppLayout */}
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          {/* Errors inside a page keep the navigation on screen */}
          <Route errorElement={<RouteErrorBoundary />}>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/accounts" element={<AccountsPage />} />
            <Route path="/accounts/:id" element={<AccountDetailPage />} />
            <Route path="/transactions" element={<TransactionsPage />} />
            <Route path="/transactions/recurring" element={<RecurringPage />} />
            <Route path="/transactions/calendar" element={<CalendarPage />} />
            <Route path="/budgets" element={<BudgetsPage />} />
            <Route path="/goals" element={<GoalsPage />} />
            <Route path="/holdings" element={<HoldingsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/settings/integrations" element={<IntegrationsPage />} />
            <Route path="/settings/profile" element={<ProfilePage />} />
            <Route path="/settings/security" element={<SecurityPage />} />
            <Route path="/settings/category-rules" element={<CategoryRulesPage />} />
            <Route path="/settings/categories" element={<CategoriesPage />} />
            <Route path="/simulators" element={<SimulatorsPage />} />
            <Route path="/simulators/mortgage" element={<MortgagePage />} />
            <Route path="/simulators/loan" element={<LoanPage />} />
            <Route path="/simulators/investment" element={<InvestmentPage />} />
            <Route path="/simulators/early-repayment" element={<EarlyRepaymentPage />} />
            <Route path="/simulators/retirement" element={<RetirementPage />} />
            <Route path="/simulators/saved" element={<SavedSimulationsPage />} />
            <Route path="/notifications" element={<NotificationsPage />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/debts" element={<DebtsPage />} />
          </Route>
        </Route>
      </Route>

      {/* 404 */}
      <Route path="*" element={<NotFoundPage />} />
    </Route>,
  ),
);

export default function App(): React.ReactElement {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ThemeSync />
        <SkipLink />
        <Suspense fallback={<PageLoader />}>
          <RouterProvider router={router} />
        </Suspense>

        {import.meta.env.DEV && <ReactQueryDevtools initialIsOpen={false} />}
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
