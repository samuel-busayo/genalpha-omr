import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { logger } from '@/utils/logger';

const log = logger.create('SecureStorage');

// ─── Key Registry ─────────────────────────────────────────────────────────────
export const STORAGE_KEYS = {
  // Authentication tokens
  ACCESS_TOKEN: 'auth.accessToken',
  REFRESH_TOKEN: 'auth.refreshToken',
  TOKEN_EXPIRY: 'auth.tokenExpiry',      // Unix ms

  // User session
  USER_PROFILE: 'session.user',
  USER_ROLE: 'session.userRole',
  USER_PERMISSIONS: 'session.permissions',
  LOGIN_MODE: 'session.loginMode',
  LAST_LOGIN_AT: 'session.lastLoginAt',
  FIRST_LOGIN_AT: 'session.firstLoginAt',

  // Marker session (Shared Marker mode)
  MARKER_NAME: 'session.markerName',
  MARKER_ID: 'session.markerId',

  // Tenant / school
  TENANT_ID: 'tenant.id',
  TENANT_CONFIG: 'tenant.config',        // JSON-encoded TenantConfig

  // Device identity
  DEVICE_UUID: 'device.uuid',
  DEVICE_FINGERPRINT: 'device.fingerprint',
  DEVICE_METADATA: 'device.metadata',   // JSON-encoded DeviceIdentity
  DEVICE_REGISTERED: 'device.registered',

  // Preferences
  REMEMBER_ME: 'prefs.rememberMe',
  BIOMETRIC_ENABLED: 'prefs.biometricEnabled',
  NOTIFICATION_PREF: 'prefs.notifications',
  REMEMBERED_EMAIL: 'prefs.rememberedEmail',

  // Theme (also used in ThemeProvider)
  THEME_PRIMARY: 'theme.primary',
  THEME_SECONDARY: 'theme.secondary',
  THEME_PRIMARY_CONTAINER: 'theme.primaryContainer',
  THEME_SECONDARY_CONTAINER: 'theme.secondaryContainer',
  THEME_SCHOOL_NAME: 'theme.schoolName',
  THEME_LOGO_URL: 'theme.logoUrl',
} as const;

export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS];

// ─── Web fallback (localStorage) ─────────────────────────────────────────────
const webStorage = {
  async getItem(key: string): Promise<string | null> {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(key);
  },
  async setItem(key: string, value: string): Promise<void> {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, value);
  },
  async removeItem(key: string): Promise<void> {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(key);
  },
};

// ─── Typed Helpers ────────────────────────────────────────────────────────────
async function getItem(key: string): Promise<string | null> {
  try {
    if (Platform.OS === 'web') return webStorage.getItem(key);
    return await SecureStore.getItemAsync(key);
  } catch (err) {
    log.warn(`Failed to read key "${key}"`, err);
    return null;
  }
}

async function setItem(key: string, value: string): Promise<void> {
  try {
    if (Platform.OS === 'web') return webStorage.setItem(key, value);
    await SecureStore.setItemAsync(key, value);
  } catch (err) {
    log.error(`Failed to write key "${key}"`, err);
    throw err;
  }
}

async function removeItem(key: string): Promise<void> {
  try {
    if (Platform.OS === 'web') return webStorage.removeItem(key);
    await SecureStore.deleteItemAsync(key);
  } catch (err) {
    log.warn(`Failed to remove key "${key}"`, err);
  }
}

async function getJson<T>(key: string): Promise<T | null> {
  const raw = await getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    log.warn(`Failed to parse JSON for key "${key}"`);
    return null;
  }
}

async function setJson<T>(key: string, value: T): Promise<void> {
  await setItem(key, JSON.stringify(value));
}

// ─── Clear Groups ─────────────────────────────────────────────────────────────
async function clearAuthData(): Promise<void> {
  await Promise.all([
    removeItem(STORAGE_KEYS.ACCESS_TOKEN),
    removeItem(STORAGE_KEYS.REFRESH_TOKEN),
    removeItem(STORAGE_KEYS.TOKEN_EXPIRY),
    removeItem(STORAGE_KEYS.USER_PROFILE),
    removeItem(STORAGE_KEYS.USER_ROLE),
    removeItem(STORAGE_KEYS.USER_PERMISSIONS),
    removeItem(STORAGE_KEYS.LOGIN_MODE),
    removeItem(STORAGE_KEYS.MARKER_NAME),
    removeItem(STORAGE_KEYS.MARKER_ID),
  ]);
}

async function clearTenantData(): Promise<void> {
  await Promise.all([
    removeItem(STORAGE_KEYS.TENANT_ID),
    removeItem(STORAGE_KEYS.TENANT_CONFIG),
    removeItem(STORAGE_KEYS.THEME_PRIMARY),
    removeItem(STORAGE_KEYS.THEME_SECONDARY),
    removeItem(STORAGE_KEYS.THEME_PRIMARY_CONTAINER),
    removeItem(STORAGE_KEYS.THEME_SECONDARY_CONTAINER),
    removeItem(STORAGE_KEYS.THEME_SCHOOL_NAME),
    removeItem(STORAGE_KEYS.THEME_LOGO_URL),
  ]);
}

// ─── Public API ───────────────────────────────────────────────────────────────
export const secureStorage = {
  getItem,
  setItem,
  removeItem,
  getJson,
  setJson,

  // Auth tokens
  getAccessToken: () => getItem(STORAGE_KEYS.ACCESS_TOKEN),
  setAccessToken: (token: string) => setItem(STORAGE_KEYS.ACCESS_TOKEN, token),
  clearAccessToken: () => removeItem(STORAGE_KEYS.ACCESS_TOKEN),

  getRefreshToken: () => getItem(STORAGE_KEYS.REFRESH_TOKEN),
  setRefreshToken: (token: string) => setItem(STORAGE_KEYS.REFRESH_TOKEN, token),
  clearRefreshToken: () => removeItem(STORAGE_KEYS.REFRESH_TOKEN),

  getTokenExpiry: async (): Promise<number | null> => {
    const raw = await getItem(STORAGE_KEYS.TOKEN_EXPIRY);
    return raw ? parseInt(raw, 10) : null;
  },
  setTokenExpiry: (expiryMs: number) =>
    setItem(STORAGE_KEYS.TOKEN_EXPIRY, String(expiryMs)),

  // Device identity
  getDeviceUuid: () => getItem(STORAGE_KEYS.DEVICE_UUID),
  setDeviceUuid: (id: string) => setItem(STORAGE_KEYS.DEVICE_UUID, id),
  getDeviceFingerprint: () => getItem(STORAGE_KEYS.DEVICE_FINGERPRINT),
  setDeviceFingerprint: (fp: string) => setItem(STORAGE_KEYS.DEVICE_FINGERPRINT, fp),
  getDeviceMetadata: <T>() => getJson<T>(STORAGE_KEYS.DEVICE_METADATA),
  setDeviceMetadata: <T>(data: T) => setJson(STORAGE_KEYS.DEVICE_METADATA, data),
  isDeviceRegistered: async (): Promise<boolean> => {
    const val = await getItem(STORAGE_KEYS.DEVICE_REGISTERED);
    return val === 'true';
  },
  markDeviceRegistered: () => setItem(STORAGE_KEYS.DEVICE_REGISTERED, 'true'),

  // Tenant config
  getTenantConfig: <T>() => getJson<T>(STORAGE_KEYS.TENANT_CONFIG),
  setTenantConfig: <T>(config: T) => setJson(STORAGE_KEYS.TENANT_CONFIG, config),
  getTenantId: () => getItem(STORAGE_KEYS.TENANT_ID),
  setTenantId: (id: string) => setItem(STORAGE_KEYS.TENANT_ID, id),

  // Preferences
  getRememberMe: async (): Promise<boolean> => {
    const val = await getItem(STORAGE_KEYS.REMEMBER_ME);
    return val === 'true';
  },
  setRememberMe: (enabled: boolean) =>
    setItem(STORAGE_KEYS.REMEMBER_ME, String(enabled)),
  getRememberedEmail: () => getItem(STORAGE_KEYS.REMEMBERED_EMAIL),
  setRememberedEmail: (email: string) => setItem(STORAGE_KEYS.REMEMBERED_EMAIL, email),
  clearRememberedEmail: () => removeItem(STORAGE_KEYS.REMEMBERED_EMAIL),
  getBiometricEnabled: async (): Promise<boolean> => {
    const val = await getItem(STORAGE_KEYS.BIOMETRIC_ENABLED);
    return val === 'true';
  },
  setBiometricEnabled: (enabled: boolean) =>
    setItem(STORAGE_KEYS.BIOMETRIC_ENABLED, String(enabled)),

  // Clear groups
  clearAuthData,
  clearTenantData,
  clearAll: async () => {
    await clearAuthData();
    await clearTenantData();
  },
};
