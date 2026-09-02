import React from 'react';
import { Redirect } from 'expo-router';
import { useAuthStore } from '@/store/authStore';

/**
 * GuestGuard — Redirects authenticated users away from auth screens (login, etc.).
 * Wrap guest-only route layouts with this guard.
 */
export function GuestGuard({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isInitialised = useAuthStore((s) => s.isInitialised);

  if (!isInitialised) return null;

  if (isAuthenticated) {
    return <Redirect href="/(app)/dashboard" />;
  }

  return <>{children}</>;
}
