import React, { useEffect } from 'react';
import { Redirect } from 'expo-router';
import { useAuthStore } from '@/store/authStore';
import { logger } from '@/utils/logger';

const log = logger.create('SessionGuard');

/**
 * SessionGuard — Validates the current session is not expired.
 *
 * Behavior:
 * - If session is valid: renders children
 * - If token is expired AND online: interceptors will handle refresh on next API call
 * - If session is completely invalid (no refresh token): redirect to login
 */
export function SessionGuard({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isInitialised, refreshToken, isTokenExpired } = useAuthStore();

  useEffect(() => {
    if (!isInitialised || !isAuthenticated) return;

    if (isTokenExpired()) {
      if (!refreshToken) {
        log.warn('Session expired with no refresh token — forcing logout');
      } else {
        log.info('Token expired — interceptors will refresh on next API call');
      }
    }
  }, [isInitialised, isAuthenticated, refreshToken, isTokenExpired]);

  if (!isInitialised) return null;

  // If authenticated but no refresh token: completely invalid session
  if (isAuthenticated && isTokenExpired() && !refreshToken) {
    return <Redirect href="/(auth)/login" />;
  }

  return <>{children}</>;
}
