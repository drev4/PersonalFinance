import type React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import type { Location } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';

interface LoginState {
  from?: Location;
  userId?: string;
}

export default function PublicRoute(): React.ReactElement {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const currentUserId = useAuthStore((state) => state.user?.id);
  const location = useLocation();

  if (isAuthenticated) {
    // Return to the page that asked for the login (see ProtectedRoute), unless it was
    // another user's
    const { from, userId } = (location.state as LoginState | null) ?? {};
    const canReturn = from !== undefined && (!userId || userId === currentUserId);
    // Creating the account also starts the session: go on to set it up
    const home = location.pathname === '/register' ? '/welcome' : '/dashboard';
    return <Navigate to={canReturn ? from : home} replace />;
  }

  return <Outlet />;
}
