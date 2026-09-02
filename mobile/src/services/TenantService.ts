// ============================================================
// TenantService — School tenant resolution after authentication
// Fetches branding + config, applies to ThemeProvider
// ============================================================

import { logger } from '@/utils/logger';
import { apiClient } from '@/services/api/client';
import { ENDPOINTS } from '@/services/api/endpoints';
import { secureStorage } from '@/storage/secureStorage';
import type { TenantConfig } from '@/types/auth';

const log = logger.create('TenantService');

class TenantService {
  /**
   * Resolve tenant configuration from the backend.
   * Stores result in SecureStore for offline restoration.
   */
  async resolve(tenantId: string): Promise<TenantConfig> {
    log.info('Resolving tenant config', { tenantId });
    const { data } = await apiClient.get<TenantConfig>(ENDPOINTS.TENANT_GET(tenantId));

    await this.persistConfig(data);
    log.info('Tenant resolved', { schoolName: data.school_name, slug: data.slug });
    return data;
  }

  /**
   * Get stored tenant config (for cold start / offline restoration).
   */
  async getStoredConfig(): Promise<TenantConfig | null> {
    return secureStorage.getTenantConfig<TenantConfig>();
  }

  /**
   * Persist tenant config to SecureStore.
   */
  async persistConfig(config: TenantConfig): Promise<void> {
    await Promise.all([
      secureStorage.setTenantConfig(config),
      secureStorage.setTenantId(config.id),
      secureStorage.setItem('theme.primary', config.theme_primary),
      secureStorage.setItem('theme.secondary', config.theme_secondary),
      secureStorage.setItem('theme.schoolName', config.school_name),
      config.logo_url
        ? secureStorage.setItem('theme.logoUrl', config.logo_url)
        : Promise.resolve(),
    ]);
  }

  /**
   * Clear all tenant data on logout.
   */
  async clearConfig(): Promise<void> {
    log.info('Clearing tenant config');
    await secureStorage.clearTenantData();
  }

  /**
   * Try to resolve tenant; if backend unavailable, fall back to cached config.
   */
  async resolveWithFallback(tenantId: string): Promise<TenantConfig | null> {
    try {
      return await this.resolve(tenantId);
    } catch (err) {
      log.warn('Tenant resolution failed — using cached config', err);
      return this.getStoredConfig();
    }
  }
}

export const tenantService = new TenantService();
