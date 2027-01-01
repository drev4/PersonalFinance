import { useRef } from 'react';
import type React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';

export default function ProtectedRoute(): React.ReactElement {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const userId = useAuthStore((state) => state.user?.id);
  const location = useLocation();

  // Remembered so that only the same person is taken back to this page
  const lastUserId = useRef(userId);
  if (userId) lastUserId.current = userId;

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location, userId: lastUserId.current }} replace />;
  }

  return <Outlet />;
}
