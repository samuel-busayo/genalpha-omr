// ============================================================
// useAuth — Primary authentication hook for screens
// Orchestrates the full login/logout flow across all services
// ============================================================

import { useState, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { useAuthStore } from '@/store/authStore';
import { useDeviceStore } from '@/store/deviceStore';
import { authenticationService } from '@/services/AuthenticationService';
import { sessionService } from '@/services/SessionService';
import { tenantService } from '@/services/TenantService';
import { deviceRegistrationManager } from '@/features/device/DeviceRegistrationManager';
import { analyticsService } from '@/services/AnalyticsService';
import { useTheme } from '@/providers/ThemeProvider';
import { logger } from '@/utils/logger';
import type { LoginMode, MarkerIdentity, TenantConfig } from '@/types/auth';

const log = logger.create('useAuth');

interface LoginOptions {
  rememberMe?: boolean;
  markerIdentity?: MarkerIdentity;
}

interface UseAuthReturn {
  isLoading: boolean;
  error: string | null;
  isAuthenticated: boolean;
  login: (email: string, password: string, mode?: LoginMode, options?: LoginOptions) => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
}

export function useAuth(): UseAuthReturn {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const authStore = useAuthStore();
  const deviceStore = useDeviceStore();
  const { applySchoolTheme, clearSchoolTheme } = useTheme();
  const queryClient = useQueryClient();

  const login = useCallback(
    async (
      email: string,
      password: string,
      mode: LoginMode = 'teacher',
      options: LoginOptions = {},
    ) => {
      setIsLoading(true);
      setError(null);

      try {
        log.info('Starting login flow', { email, mode });

        // 1. Authenticate with backend
        const { response, session } = await authenticationService.login(email, password, mode);

        // 2. Persist to auth store
        await authStore.login(response.tokens.access_token, response.tokens.refresh_token, session);

        // 3. Resolve tenant branding
        let tenant: TenantConfig | null = null;
        if (session.tenantId) {
          tenant = await tenantService.resolveWithFallback(session.tenantId);
          if (tenant) {
            authStore.setTenant(tenant);
            await applySchoolTheme({
              primary: tenant.theme_primary,
              primaryContainer: tenant.theme_primary + '33',
              secondary: tenant.theme_secondary,
              secondaryContainer: tenant.theme_secondary + '33',
              schoolName: tenant.school_name,
              logoUrl: tenant.logo_url,
            });
          }
        }

        // 4. Marker identity (Shared Marker mode)
        if (mode === 'shared_marker' && options.markerIdentity) {
          authStore.setMarkerIdentity(options.markerIdentity);
        }

        // 5. Device identity and registration
        await deviceStore.recordLogin();
        if (session.tenantId) {
          await deviceRegistrationManager.register(session.tenantId, session.id);
        }

        // 6. Analytics
        analyticsService.identify(session.id, { role: session.role, tenantId: session.tenantId });
        analyticsService.track('login_success', { method: mode });

        log.info('Login flow complete', { userId: session.id, mode });
      } catch (err: unknown) {
        const message = getErrorMessage(err);
        setError(message);
        analyticsService.track('login_failed', { error: message });
        log.error('Login flow failed', err);
        throw err;
      } finally {
        setIsLoading(false);
      }
    },
    [authStore, deviceStore, applySchoolTheme],
  );

  const logout = useCallback(async () => {
    setIsLoading(true);
    try {
      log.info('Starting logout flow');

      // 1. Revoke token on backend (non-fatal if fails)
      const { refreshToken } = authStore;
      if (refreshToken) {
        await authenticationService.logout(refreshToken);
      }

      // 2. Clear all local state
      await authStore.logout();
      await sessionService.clearSession();

      // 3. Clear tenant branding
      await tenantService.clearConfig();
      await clearSchoolTheme();

      // 4. Clear TanStack Query cache
      queryClient.clear();

      // 5. Analytics reset
      analyticsService.reset();

      log.info('Logout complete');
    } catch (err) {
      log.error('Logout failed', err);
    } finally {
      setIsLoading(false);
    }
  }, [authStore, clearSchoolTheme, queryClient]);

  return {
    isLoading,
    error,
    isAuthenticated: authStore.isAuthenticated,
    login,
    logout,
    clearError: () => setError(null),
  };
}

function getErrorMessage(err: unknown): string {
  if (err && typeof err === 'object') {
    const e = err as { message?: string; response?: { data?: { message?: string } } };
    return (
      e.response?.data?.message ??
      e.message ??
      'Authentication failed. Please try again.'
    );
  }
  return 'An unexpected error occurred.';
}
