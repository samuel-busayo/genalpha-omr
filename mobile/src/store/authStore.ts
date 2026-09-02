import { create } from 'zustand';

import { secureStorage } from '@/storage/secureStorage';
import { logger } from '@/utils/logger';
import type { UserSession, LoginMode, MarkerIdentity, TenantConfig, AppPermission } from '@/types/auth';

const log = logger.create('AuthStore');

interface AuthState {
  // ── State ──────────────────────────────────────────────────────────────────
  accessToken: string | null;
  refreshToken: string | null;
  session: UserSession | null;
  markerIdentity: MarkerIdentity | null;
  tenant: TenantConfig | null;
  isAuthenticated: boolean;
  isInitialised: boolean;

  // ── Derived helpers ────────────────────────────────────────────────────────
  isTokenExpired: () => boolean;
  loginMode: LoginMode | null;

  // ── Actions ────────────────────────────────────────────────────────────────
  initialise: () => Promise<void>;
  login: (
    accessToken: string,
    refreshToken: string,
    session: UserSession,
  ) => Promise<void>;
  logout: () => Promise<void>;
  refreshAccessToken: (newToken: string, newRefreshToken?: string) => void;
  setMarkerIdentity: (identity: MarkerIdentity | null) => void;
  setTenant: (tenant: TenantConfig | null) => void;
  setPermissions: (permissions: AppPermission[]) => void;
  updateSession: (updates: Partial<UserSession>) => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  accessToken: null,
  refreshToken: null,
  session: null,
  markerIdentity: null,
  tenant: null,
  isAuthenticated: false,
  isInitialised: false,

  get loginMode() {
    return get().session?.loginMode ?? null;
  },

  isTokenExpired: () => {
    const { session } = get();
    if (!session?.tokenExpiresAt) return true;
    return Date.now() >= session.tokenExpiresAt - 30_000; // 30s buffer
  },

  // ── Initialise: cold start session restore ─────────────────────────────────
  initialise: async () => {
    if (get().isInitialised) return;
    try {
      const accessToken = await secureStorage.getAccessToken();
      const refreshToken = await secureStorage.getRefreshToken();
      const sessionStr = await secureStorage.getItem('session.user');
      const tenantStr = await secureStorage.getTenantConfig<TenantConfig>();

      if (accessToken && refreshToken && sessionStr) {
        const session = JSON.parse(sessionStr) as UserSession;
        set({
          accessToken,
          refreshToken,
          session,
          tenant: tenantStr ?? null,
          isAuthenticated: true,
        });
        log.info('Auth restored', { userId: session.id, mode: session.loginMode });
      } else {
        log.info('No active session found');
      }
    } catch (err) {
      log.error('Failed to initialise auth store', err);
    } finally {
      set({ isInitialised: true });
    }
  },

  // ── Login ──────────────────────────────────────────────────────────────────
  login: async (accessToken, refreshToken, session) => {
    try {
      await secureStorage.setAccessToken(accessToken);
      await secureStorage.setRefreshToken(refreshToken);
      await secureStorage.setItem('session.user', JSON.stringify(session));

      if (session.tokenExpiresAt) {
        await secureStorage.setTokenExpiry(session.tokenExpiresAt);
      }
      if (session.tenantId) {
        await secureStorage.setTenantId(session.tenantId);
      }

      set({ accessToken, refreshToken, session, isAuthenticated: true });
      log.info('Login persisted', { userId: session.id, mode: session.loginMode });
    } catch (err) {
      log.error('Failed to persist login session', err);
      throw err;
    }
  },

  // ── Logout ─────────────────────────────────────────────────────────────────
  logout: async () => {
    try {
      await secureStorage.clearAuthData();
      await secureStorage.clearTenantData();
      set({
        accessToken: null,
        refreshToken: null,
        session: null,
        markerIdentity: null,
        tenant: null,
        isAuthenticated: false,
      });
      log.info('Logout complete');
    } catch (err) {
      log.error('Logout cleanup failed', err);
    }
  },

  // ── Token refresh ──────────────────────────────────────────────────────────
  refreshAccessToken: (newToken, newRefreshToken) => {
    secureStorage.setAccessToken(newToken).catch((e) =>
      log.error('Failed to persist refreshed access token', e),
    );
    if (newRefreshToken) {
      secureStorage.setRefreshToken(newRefreshToken).catch((e) =>
        log.error('Failed to persist refreshed refresh token', e),
      );
    }

    const { session } = get();
    if (session) {
      const tokenExpiresAt = (() => {
        try {
          const parts = newToken.split('.');
          if (parts.length !== 3) return session.tokenExpiresAt;
          const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
          return typeof payload.exp === 'number' ? payload.exp * 1000 : session.tokenExpiresAt;
        } catch { return session.tokenExpiresAt; }
      })();

      set({
        accessToken: newToken,
        ...(newRefreshToken ? { refreshToken: newRefreshToken } : {}),
        session: { ...session, tokenExpiresAt },
      });
    } else {
      set({ accessToken: newToken, ...(newRefreshToken ? { refreshToken: newRefreshToken } : {}) });
    }
    log.info('Access token refreshed');
  },

  // ── Marker identity (Shared Marker mode) ───────────────────────────────────
  setMarkerIdentity: (identity) => {
    set({ markerIdentity: identity });
    if (identity) {
      secureStorage.setItem('session.markerName', identity.markerName).catch(log.error);
      if (identity.markerId) {
        secureStorage.setItem('session.markerId', identity.markerId).catch(log.error);
      }
    }
  },

  // ── Tenant ─────────────────────────────────────────────────────────────────
  setTenant: (tenant) => {
    set({ tenant });
  },

  // ── Permissions ────────────────────────────────────────────────────────────
  setPermissions: (permissions) => {
    set((state) => ({
      session: state.session ? { ...state.session, permissions } : null,
    }));
  },

  // ── Session update ─────────────────────────────────────────────────────────
  updateSession: (updates) => {
    set((state) => ({
      session: state.session ? { ...state.session, ...updates } : null,
    }));
  },
}));
