/* eslint-disable react-hooks/purity */
// ============================================================
// useSession — Session state and lifecycle hook
// ============================================================
import { useAuthStore } from '@/store/authStore';

export function useSession() {
  const store = useAuthStore();
  const { session, isAuthenticated, isTokenExpired } = store;

  const tokenExpiresAt = session?.tokenExpiresAt ?? null;
  const isExpired = isTokenExpired();
  const isOfflineCapable = isAuthenticated; // Has a refresh token cached locally

  // eslint-disable-next-line react-hooks/purity
  const sessionAgeHours =
    session?.loginAt
      ? (Date.now() - session.loginAt) / (1000 * 60 * 60)
      : null;

  // eslint-disable-next-line react-hooks/purity
  const expiresInMinutes =
    tokenExpiresAt
      ? Math.max(0, (tokenExpiresAt - Date.now()) / 60_000)
      : null;

  return {
    session,
    isAuthenticated,
    isExpired,
    isOfflineCapable,
    sessionAgeHours,
    expiresInMinutes,
    loginMode: session?.loginMode ?? null,
    userRole: session?.role ?? null,
    tenantId: session?.tenantId ?? null,
  };
}
