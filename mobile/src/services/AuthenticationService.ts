// ============================================================
// AuthenticationService — Core authentication orchestrator
// Mirrors the backend POST /api/v1/auth/* contract
// ============================================================

import { logger } from '@/utils/logger';
import { secureStorage } from '@/storage/secureStorage';
import { apiClient } from '@/services/api/client';
import { ENDPOINTS } from '@/services/api/endpoints';
import type {
  LoginRequest,
  LoginResponse,
  AuthTokens,
  ForgotPasswordRequest,
  ResetPasswordRequest,
  LogoutRequest,
  AuthUser,
  LoginMode,
  UserSession,
} from '@/types/auth';

const log = logger.create('AuthenticationService');

// ─── JWT Utilities ────────────────────────────────────────────────────────────

/** Decode the expiry from a JWT payload (without verifying signature) */
export function decodeTokenExpiry(token: string): number | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    // base64url decode
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (typeof payload.exp === 'number') {
      return payload.exp * 1000; // Convert seconds to ms
    }
    return null;
  } catch {
    return null;
  }
}

/** Returns true if a token is expired (with 30-second buffer) */
export function isTokenExpired(token: string): boolean {
  const expiry = decodeTokenExpiry(token);
  if (!expiry) return true;
  return Date.now() >= expiry - 30_000; // 30s buffer
}

// ─── Service ──────────────────────────────────────────────────────────────────

class AuthenticationService {
  /**
   * Login with email + password.
   * Stores tokens + user profile in SecureStore.
   * Returns the full LoginResponse for further processing (tenant resolution, etc.).
   */
  async login(
    email: string,
    password: string,
    loginMode: LoginMode = 'teacher',
  ): Promise<{ response: LoginResponse; session: UserSession }> {
    log.info('Initiating login', { email, loginMode });

    const body: LoginRequest = { email, password };
    const { data } = await apiClient.post<LoginResponse>(ENDPOINTS.AUTH_LOGIN, body);
    const { user, tokens } = data;

    const tokenExpiresAt = decodeTokenExpiry(tokens.access_token);
    const now = Date.now();

    const session: UserSession = {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      role: user.role,
      tenantId: user.tenant_id,
      permissions: [],
      loginMode,
      tokenExpiresAt,
      loginAt: now,
    };

    // Persist to secure storage
    await Promise.all([
      secureStorage.setAccessToken(tokens.access_token),
      secureStorage.setRefreshToken(tokens.refresh_token),
      tokens.access_token && tokenExpiresAt
        ? secureStorage.setTokenExpiry(tokenExpiresAt)
        : Promise.resolve(),
      secureStorage.setJson(secureStorage.getItem.name, session), // Stored separately below
      secureStorage.setItem('session.user', JSON.stringify(session)),
      secureStorage.setItem('session.loginMode', loginMode),
      user.tenant_id ? secureStorage.setTenantId(user.tenant_id) : Promise.resolve(),
    ]);

    // Update last login timestamp on device metadata
    await secureStorage.setItem('session.lastLoginAt', String(now));

    log.info('Login successful', { userId: user.id, role: user.role, tenantId: user.tenant_id });
    return { response: data, session };
  }

  /**
   * Refresh the access token using the stored refresh token.
   * Returns new tokens.
   */
  async refreshToken(refreshToken: string): Promise<AuthTokens> {
    log.info('Refreshing access token');
    const { data } = await apiClient.post<AuthTokens>(ENDPOINTS.AUTH_REFRESH, {
      refresh_token: refreshToken,
    });
    log.info('Token refresh successful');
    return data;
  }

  /**
   * Logout: revoke the refresh token on the server side.
   * UI cleanup (stores, query cache) is handled by SessionService.
   */
  async logout(refreshToken: string): Promise<void> {
    log.info('Revoking refresh token on server');
    try {
      const body: LogoutRequest = { refresh_token: refreshToken };
      await apiClient.post(ENDPOINTS.AUTH_LOGOUT, body);
      log.info('Server-side logout successful');
    } catch (err) {
      // Non-fatal: continue with local logout even if server call fails
      log.warn('Server logout failed — proceeding with local cleanup', err);
    }
  }

  /**
   * Get the currently authenticated user's profile.
   */
  async getMe(): Promise<AuthUser> {
    const { data } = await apiClient.get<AuthUser>(ENDPOINTS.AUTH_ME);
    return data;
  }

  /**
   * Send forgot password email.
   */
  async forgotPassword(email: string): Promise<void> {
    log.info('Sending forgot password request', { email });
    const body: ForgotPasswordRequest = { email };
    await apiClient.post(ENDPOINTS.AUTH_FORGOT_PASSWORD, body);
    log.info('Forgot password email sent');
  }

  /**
   * Confirm password reset with token + new password.
   */
  async resetPassword(token: string, newPassword: string): Promise<void> {
    log.info('Submitting password reset');
    const body: ResetPasswordRequest = { token, new_password: newPassword };
    await apiClient.post(ENDPOINTS.AUTH_RESET_PASSWORD, body);
    log.info('Password reset successful');
  }

  /**
   * Validate stored token. Returns true if still valid.
   */
  async validateStoredToken(): Promise<boolean> {
    const token = await secureStorage.getAccessToken();
    if (!token) return false;
    return !isTokenExpired(token);
  }
}

export const authenticationService = new AuthenticationService();
