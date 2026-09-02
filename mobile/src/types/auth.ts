// ============================================================
// GenAlpha OMR Mobile — Auth Domain Types
// Mirrors backend DTOs in backend/src/features/auth/dto.rs
// ============================================================

// ── Enums ─────────────────────────────────────────────────────────────────────

export type UserRole = 'admin' | 'teacher' | 'examiner' | 'super_admin';

export type LoginMode = 'teacher' | 'shared_marker';

export type AppPermission =
  | 'camera'
  | 'mediaLibrary'
  | 'notifications'
  | 'biometric';

export type PermissionStatus =
  | 'granted'
  | 'denied'
  | 'undetermined'
  | 'restricted'
  | 'limited';

export type BiometricType = 'fingerprint' | 'facial_recognition' | 'iris';

export type NetworkType = 'wifi' | 'cellular' | 'ethernet' | 'none' | 'unknown';

export type ApiErrorCode =
  | 'INVALID_CREDENTIALS'
  | 'SESSION_EXPIRED'
  | 'REFRESH_FAILED'
  | 'NETWORK_ERROR'
  | 'SERVER_ERROR'
  | 'DEVICE_NOT_REGISTERED'
  | 'TENANT_NOT_FOUND'
  | 'PERMISSION_DENIED'
  | 'BIOMETRIC_FAILED'
  | 'BIOMETRIC_NOT_ENROLLED'
  | 'BIOMETRIC_NOT_AVAILABLE'
  | 'OFFLINE_AUTH_REQUIRED'
  | 'TOKEN_EXPIRED'
  | 'UNKNOWN';

// ── Request DTOs (matching backend) ───────────────────────────────────────────

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RefreshTokenRequest {
  refresh_token: string;
}

export interface ForgotPasswordRequest {
  email: string;
}

export interface ResetPasswordRequest {
  token: string;
  new_password: string;
}

export interface LogoutRequest {
  refresh_token: string;
}

// ── Response DTOs (matching backend) ──────────────────────────────────────────

export interface AuthTokens {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number; // seconds
}

export interface AuthUser {
  id: string;         // UUID
  full_name: string;
  email: string;
  role: UserRole;
  tenant_id: string | null;
}

export interface LoginResponse {
  user: AuthUser;
  tokens: AuthTokens;
}

// ── Tenant / School ────────────────────────────────────────────────────────────

export interface TenantConfig {
  id: string;              // UUID
  school_name: string;
  slug: string;
  logo_url: string | null;
  theme_primary: string;   // hex color
  theme_secondary: string; // hex color
  contact_email?: string;
}

// ── Session ────────────────────────────────────────────────────────────────────

/** Stored in Zustand + secure storage. Derived from LoginResponse. */
export interface UserSession {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  tenantId: string | null;
  permissions: AppPermission[];
  loginMode: LoginMode;
  tokenExpiresAt: number | null; // Unix timestamp (ms)
  loginAt: number;               // Unix timestamp (ms)
}

/** Marker-specific identity (Shared Marker mode only). */
export interface MarkerIdentity {
  markerName: string;
  markerId: string | null;
  deviceId: string;
  loginAt: number; // Unix timestamp (ms)
}

// ── Device Identity ────────────────────────────────────────────────────────────

export interface DeviceIdentity {
  uuid: string;
  fingerprint: string;        // SHA-256(uuid + model + os)
  model: string;
  manufacturer: string;
  os: 'ios' | 'android' | 'web';
  os_version: string;
  app_version: string;
  build_number: string;
  screen_width: number;
  screen_height: number;
  timezone: string;
  locale: string;
  installed_at: number;       // Unix timestamp (ms)
  first_login_at: number | null;
  last_login_at: number | null;
  last_sync_at: number | null;
}

export interface DeviceRegistrationPayload {
  device_uuid: string;
  fingerprint: string;
  model: string;
  manufacturer: string;
  os: string;
  os_version: string;
  app_version: string;
  tenant_id: string;
  user_id: string;
}

// ── Biometrics ─────────────────────────────────────────────────────────────────

export interface BiometricCapability {
  isAvailable: boolean;
  isEnrolled: boolean;
  supportedTypes: BiometricType[];
}

// ── Connectivity ───────────────────────────────────────────────────────────────

export interface ConnectivityState {
  isOnline: boolean;
  networkType: NetworkType;
  isExpensive: boolean;  // cellular/metered connection
  isRoaming: boolean;
  latencyMs: number | null;
}
