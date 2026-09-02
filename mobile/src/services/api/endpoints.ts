// ============================================================
// GenAlpha OMR Mobile — Centralized API Endpoint Constants
// ============================================================

const BASE = '/api/v1';

export const ENDPOINTS = {
  // Authentication
  AUTH_LOGIN: `${BASE}/auth/login`,
  AUTH_REFRESH: `${BASE}/auth/refresh`,
  AUTH_LOGOUT: `${BASE}/auth/logout`,
  AUTH_ME: `${BASE}/auth/me`,
  AUTH_FORGOT_PASSWORD: `${BASE}/auth/forgot-password`,
  AUTH_RESET_PASSWORD: `${BASE}/auth/reset-password`,

  // Device
  DEVICE_REGISTER: `${BASE}/device/register`,

  // Tenant
  TENANT_GET: (tenantId: string) => `${BASE}/tenants/${tenantId}`,

  // Examination Packages
  PACKAGES_LIST: `${BASE}/packages`,
  PACKAGE_GET: (id: string) => `${BASE}/packages/${id}`,
  PACKAGE_DOWNLOAD: (id: string) => `${BASE}/packages/${id}/download`,

  // Results & Synchronization (Phase M9)
  RESULTS_INGEST: `${BASE}/results/packages/ingest`,
} as const;


