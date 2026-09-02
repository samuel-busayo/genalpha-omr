import React from 'react';
import { Redirect } from 'expo-router';
import { useAuthStore } from '@/store/authStore';

/**
 * AuthGuard — Redirects to login if the user is not authenticated.
 * Wrap authenticated route layouts with this guard.
 */
export function AuthGuard({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isInitialised = useAuthStore((s) => s.isInitialised);

  // Don't redirect until store is hydrated from SecureStore
  if (!isInitialised) return null;

  if (!isAuthenticated) {
    return <Redirect href="/(auth)/login" />;
  }

  return <>{children}</>;
}
