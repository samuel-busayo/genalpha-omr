// ============================================================
// DeviceService — Device identity orchestrator
// Manages persistent device UUID and registration lifecycle
// ============================================================

import * as Crypto from 'expo-crypto';
import * as Device from 'expo-device';
import { Dimensions, Platform } from 'react-native';

import { logger } from '@/utils/logger';
import { secureStorage } from '@/storage/secureStorage';
import { AppConfig } from '@/config/env';
import type { DeviceIdentity, DeviceRegistrationPayload } from '@/types/auth';

const log = logger.create('DeviceService');

class DeviceService {
  /**
   * Get or create a persistent device identity.
   * UUID is generated once on first call and stored in SecureStore.
   * All fields survive app restarts.
   */
  async getOrCreateIdentity(): Promise<DeviceIdentity> {
    // Try to load existing identity from storage
    const stored = await secureStorage.getDeviceMetadata<DeviceIdentity>();
    if (stored?.uuid) {
      log.debug('Loaded existing device identity', { uuid: stored.uuid });
      return stored;
    }

    log.info('Creating new device identity');
    const identity = await this.buildIdentity();
    await secureStorage.setDeviceUuid(identity.uuid);
    await secureStorage.setDeviceFingerprint(identity.fingerprint);
    await secureStorage.setDeviceMetadata(identity);

    log.info('Device identity created', { uuid: identity.uuid });
    return identity;
  }

  /**
   * Build a fresh DeviceIdentity using system APIs.
   */
  private async buildIdentity(): Promise<DeviceIdentity> {
    const uuid = await Crypto.randomUUID();
    const { width, height } = Dimensions.get('screen');

    const os = (Platform.OS as 'ios' | 'android' | 'web');
    const model = Device.modelName ?? 'Unknown';
    const manufacturer = Device.manufacturer ?? 'Unknown';
    const os_version = Device.osVersion ?? Platform.Version?.toString() ?? 'Unknown';
    const app_version = AppConfig.appVersion;
    const build_number = AppConfig.buildNumber ?? '0';

    // Locale (fallback to 'en-US' if unavailable)
    let locale = 'en-US';
    try {
      locale = Intl.DateTimeFormat().resolvedOptions().locale ?? 'en-US';
    } catch { /* ignore */ }

    // Timezone
    let timezone = 'UTC';
    try {
      timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch { /* ignore */ }

    // SHA-256 fingerprint
    const fingerprintSource = `${uuid}:${model}:${manufacturer}:${os}`;
    const fingerprint = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      fingerprintSource,
    );

    return {
      uuid,
      fingerprint,
      model,
      manufacturer,
      os,
      os_version,
      app_version,
      build_number,
      screen_width: width,
      screen_height: height,
      timezone,
      locale,
      installed_at: Date.now(),
      first_login_at: null,
      last_login_at: null,
      last_sync_at: null,
    };
  }

  /**
   * Update last login timestamp in the stored identity.
   */
  async recordLogin(): Promise<void> {
    const identity = await secureStorage.getDeviceMetadata<DeviceIdentity>();
    if (!identity) return;

    const now = Date.now();
    const updated: DeviceIdentity = {
      ...identity,
      first_login_at: identity.first_login_at ?? now,
      last_login_at: now,
    };

    await secureStorage.setDeviceMetadata(updated);
  }

  /**
   * Update last sync timestamp.
   */
  async recordSync(): Promise<void> {
    const identity = await secureStorage.getDeviceMetadata<DeviceIdentity>();
    if (!identity) return;

    await secureStorage.setDeviceMetadata({
      ...identity,
      last_sync_at: Date.now(),
    });
  }

  /**
   * Build a device registration payload for the backend.
   */
  async buildRegistrationPayload(
    tenantId: string,
    userId: string,
  ): Promise<DeviceRegistrationPayload> {
    const identity = await this.getOrCreateIdentity();
    return {
      device_uuid: identity.uuid,
      fingerprint: identity.fingerprint,
      model: identity.model,
      manufacturer: identity.manufacturer,
      os: identity.os,
      os_version: identity.os_version,
      app_version: identity.app_version,
      tenant_id: tenantId,
      user_id: userId,
    };
  }

  /**
   * Get the device UUID (fast path — from secure storage).
   */
  async getDeviceId(): Promise<string | null> {
    return secureStorage.getDeviceUuid();
  }
}

export const deviceService = new DeviceService();
