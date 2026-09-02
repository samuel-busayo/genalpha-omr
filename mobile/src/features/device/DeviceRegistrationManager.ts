// ============================================================
// DeviceRegistrationManager — Device lifecycle management
// Handles registration, metadata updates, and trust tracking
// ============================================================

import { logger } from '@/utils/logger';
import { apiClient } from '@/services/api/client';
import { ENDPOINTS } from '@/services/api/endpoints';
import { deviceService } from '@/services/DeviceService';
import { secureStorage } from '@/storage/secureStorage';

const log = logger.create('DeviceRegistrationManager');

class DeviceRegistrationManager {
  /**
   * Register this device with the backend after first successful login.
   * Gracefully degrades if the backend endpoint is not yet live.
   */
  async register(tenantId: string, userId: string): Promise<void> {
    const alreadyRegistered = await secureStorage.isDeviceRegistered();
    if (alreadyRegistered) {
      log.debug('Device already registered — skipping');
      return;
    }

    try {
      log.info('Registering device with backend', { tenantId, userId });
      const payload = await deviceService.buildRegistrationPayload(tenantId, userId);

      await apiClient.post(ENDPOINTS.DEVICE_REGISTER, payload);
      await secureStorage.markDeviceRegistered();
      log.info('Device registered successfully');
    } catch (err) {
      // Non-fatal: registration is best-effort; device still works offline
      log.warn('Device registration failed (will retry on next login)', err);
    }
  }

  /**
   * Check if this device is registered.
   */
  async isRegistered(): Promise<boolean> {
    return secureStorage.isDeviceRegistered();
  }

  /**
   * Update device metadata (e.g., after OS update or app version change).
   */
  async updateMetadata(): Promise<void> {
    try {
      const identity = await deviceService.getOrCreateIdentity();
      await secureStorage.setDeviceMetadata(identity);
      log.info('Device metadata updated');
    } catch (err) {
      log.warn('Failed to update device metadata', err);
    }
  }

  /**
   * Track the last active timestamp.
   */
  async trackLastActive(): Promise<void> {
    await secureStorage.setItem('device.lastActive', String(Date.now()));
  }

  /**
   * Get the last active timestamp.
   */
  async getLastActive(): Promise<number | null> {
    const raw = await secureStorage.getItem('device.lastActive');
    return raw ? parseInt(raw, 10) : null;
  }
}

export const deviceRegistrationManager = new DeviceRegistrationManager();
