// ============================================================
// DeviceRepository — SQLite persistence for device identity
// ============================================================

import { BaseRepository } from './BaseRepository';
import { logger } from '@/utils/logger';
import type { DeviceIdentity } from '@/types/auth';

const log = logger.create('DeviceRepository');

interface DeviceRow {
  id: string;
  uuid: string;
  fingerprint: string;
  model: string | null;
  manufacturer: string | null;
  os: string;
  os_version: string | null;
  app_version: string | null;
  build_number: string | null;
  screen_width: number | null;
  screen_height: number | null;
  timezone: string | null;
  locale: string | null;
  installed_at: number;
  first_login_at: number | null;
  last_login_at: number | null;
  last_sync_at: number | null;
}

export class DeviceRepository extends BaseRepository {
  /**
   * Upsert device identity record (singleton row: id = 'singleton').
   */
  async saveIdentity(device: DeviceIdentity): Promise<void> {
    await this.execute(
      `INSERT INTO device_identity
        (id, uuid, fingerprint, model, manufacturer, os, os_version, app_version, build_number,
         screen_width, screen_height, timezone, locale, installed_at, first_login_at, last_login_at, last_sync_at)
       VALUES ('singleton', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         fingerprint = excluded.fingerprint,
         model = excluded.model,
         manufacturer = excluded.manufacturer,
         os_version = excluded.os_version,
         app_version = excluded.app_version,
         build_number = excluded.build_number,
         screen_width = excluded.screen_width,
         screen_height = excluded.screen_height,
         timezone = excluded.timezone,
         locale = excluded.locale,
         first_login_at = COALESCE(device_identity.first_login_at, excluded.first_login_at),
         last_login_at = excluded.last_login_at,
         last_sync_at = excluded.last_sync_at`,
      [
        device.uuid,
        device.fingerprint,
        device.model,
        device.manufacturer,
        device.os,
        device.os_version,
        device.app_version,
        device.build_number,
        device.screen_width,
        device.screen_height,
        device.timezone,
        device.locale,
        device.installed_at,
        device.first_login_at,
        device.last_login_at,
        device.last_sync_at,
      ],
    );
    log.debug('Device identity saved', { uuid: device.uuid });
  }

  /**
   * Get the stored device identity.
   */
  async getIdentity(): Promise<DeviceIdentity | null> {
    const row = await this.queryFirst<DeviceRow>(
      'SELECT * FROM device_identity WHERE id = ?',
      ['singleton'],
    );
    if (!row) return null;
    return {
      uuid: row.uuid,
      fingerprint: row.fingerprint,
      model: row.model ?? 'Unknown',
      manufacturer: row.manufacturer ?? 'Unknown',
      os: row.os as DeviceIdentity['os'],
      os_version: row.os_version ?? 'Unknown',
      app_version: row.app_version ?? 'Unknown',
      build_number: row.build_number ?? '0',
      screen_width: row.screen_width ?? 0,
      screen_height: row.screen_height ?? 0,
      timezone: row.timezone ?? 'UTC',
      locale: row.locale ?? 'en-US',
      installed_at: row.installed_at,
      first_login_at: row.first_login_at,
      last_login_at: row.last_login_at,
      last_sync_at: row.last_sync_at,
    };
  }

  /**
   * Update the last active timestamps.
   */
  async updateLastActive(field: 'last_login_at' | 'last_sync_at'): Promise<void> {
    await this.execute(
      `UPDATE device_identity SET ${field} = ? WHERE id = 'singleton'`,
      [Date.now()],
    );
  }
}

export const deviceRepository = new DeviceRepository();
