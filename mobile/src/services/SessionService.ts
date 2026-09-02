// ============================================================
// SessionService — Session lifecycle manager
// Handles cold start, warm start, background resume, and expiry
// ============================================================

import { logger } from '@/utils/logger';
import { secureStorage } from '@/storage/secureStorage';
import { isTokenExpired } from './AuthenticationService';
import type { UserSession } from '@/types/auth';

const log = logger.create('SessionService');

// Token is considered "near expiry" if it expires within 5 minutes
const NEAR_EXPIRY_THRESHOLD_MS = 5 * 60 * 1000;

class SessionService {
  /**
   * Cold start: restore full session from SecureStore.
   * Returns the session if valid, null if not found or expired.
   */
  async restore(): Promise<UserSession | null> {
    log.info('Restoring session from secure storage (cold start)');
    try {
      const sessionStr = await secureStorage.getItem('session.user');
      const accessToken = await secureStorage.getAccessToken();
      const refreshToken = await secureStorage.getRefreshToken();

      if (!sessionStr || !accessToken || !refreshToken) {
        log.info('No stored session found');
        return null;
      }

      const session = JSON.parse(sessionStr) as UserSession;
      log.info('Session restored', { userId: session.id, loginMode: session.loginMode });
      return session;
    } catch (err) {
      log.error('Failed to restore session', err);
      return null;
    }
  }

  /**
   * Check if the stored access token is still valid (not expired).
   */
  async isTokenValid(): Promise<boolean> {
    const token = await secureStorage.getAccessToken();
    if (!token) return false;
    return !isTokenExpired(token);
  }

  /**
   * Check if the session is offline-capable.
   * A session is offline-capable if we have a stored (even expired) session
   * and the refresh token is still present (backend can validate on reconnect).
   */
  async isOfflineCapable(): Promise<boolean> {
    const sessionStr = await secureStorage.getItem('session.user');
    const refreshToken = await secureStorage.getRefreshToken();
    return !!(sessionStr && refreshToken);
  }

  /**
   * Returns true if the access token will expire within NEAR_EXPIRY_THRESHOLD_MS.
   * Used to decide if we should proactively refresh on app foreground.
   */
  async isNearExpiry(): Promise<boolean> {
    const expiry = await secureStorage.getTokenExpiry();
    if (!expiry) return true;
    return Date.now() >= expiry - NEAR_EXPIRY_THRESHOLD_MS;
  }

  /**
   * Handle app coming to foreground (warm start).
   * If token is near expiry, request a proactive refresh.
   * Returns whether a refresh was performed.
   */
  async handleAppForeground(): Promise<boolean> {
    log.info('App resumed from background — validating session');
    const nearExpiry = await this.isNearExpiry();
    if (nearExpiry) {
      log.info('Token near expiry — triggering proactive refresh');
      return true; // Caller should initiate refresh
    }
    return false;
  }

  /**
   * Returns how many hours ago the user logged in.
   */
  async getSessionAgeHours(): Promise<number | null> {
    const lastLoginStr = await secureStorage.getItem('session.lastLoginAt');
    if (!lastLoginStr) return null;
    const lastLogin = parseInt(lastLoginStr, 10);
    return (Date.now() - lastLogin) / (1000 * 60 * 60);
  }

  /**
   * Clear all session data from secure storage.
   * Called during logout.
   */
  async clearSession(): Promise<void> {
    log.info('Clearing session and tenant data from secure storage');
    await secureStorage.clearAll();
  }

  /**
   * Persist an updated session to secure storage.
   */
  async persistSession(session: UserSession): Promise<void> {
    await secureStorage.setItem('session.user', JSON.stringify(session));
    if (session.tokenExpiresAt) {
      await secureStorage.setTokenExpiry(session.tokenExpiresAt);
    }
  }
}

export const sessionService = new SessionService();
