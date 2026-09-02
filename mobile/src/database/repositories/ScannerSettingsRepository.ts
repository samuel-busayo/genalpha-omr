// ============================================================
// ScannerSettingsRepository — SQLite persistence for camera scanner preferences
// ============================================================

import { BaseRepository } from './BaseRepository';
import { logger } from '@/utils/logger';
import type { ScannerSettings, FlashMode } from '@/types/workspace';

const log = logger.create('ScannerSettingsRepository');

interface ScannerSettingsRow {
  id: string;
  flash_mode: FlashMode;
  auto_capture_enabled: number;
  grid_enabled: number;
  auto_enhance_enabled: number;
  capture_quality: number;
  stability_duration_ms: number;
  blur_threshold: number;
  brightness_min: number;
  brightness_max: number;
}

function mapRowToSettings(row: ScannerSettingsRow): ScannerSettings {
  return {
    id: 'singleton',
    flashMode: row.flash_mode,
    autoCaptureEnabled: row.auto_capture_enabled === 1,
    gridEnabled: row.grid_enabled === 1,
    autoEnhanceEnabled: row.auto_enhance_enabled === 1,
    captureQuality: row.capture_quality,
    stabilityDurationMs: row.stability_duration_ms,
    blurThreshold: row.blur_threshold,
    brightnessMin: row.brightness_min,
    brightnessMax: row.brightness_max,
  };
}

export class ScannerSettingsRepository extends BaseRepository {
  async getSettings(): Promise<ScannerSettings> {
    const row = await this.queryFirst<ScannerSettingsRow>(
      "SELECT * FROM scanner_settings WHERE id = 'singleton'"
    );

    if (!row) {
      const defaultSettings: ScannerSettings = {
        id: 'singleton',
        flashMode: 'off',
        autoCaptureEnabled: true,
        gridEnabled: false,
        autoEnhanceEnabled: true,
        captureQuality: 0.9,
        stabilityDurationMs: 1500,
        blurThreshold: 0.6,
        brightnessMin: 0.3,
        brightnessMax: 0.85,
      };
      await this.saveSettings(defaultSettings);
      return defaultSettings;
    }

    return mapRowToSettings(row);
  }

  async saveSettings(settings: ScannerSettings): Promise<void> {
    await this.execute(
      `INSERT OR REPLACE INTO scanner_settings (
        id, flash_mode, auto_capture_enabled, grid_enabled, auto_enhance_enabled,
        capture_quality, stability_duration_ms, blur_threshold, brightness_min, brightness_max
      ) VALUES ('singleton', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        settings.flashMode,
        settings.autoCaptureEnabled ? 1 : 0,
        settings.gridEnabled ? 1 : 0,
        settings.autoEnhanceEnabled ? 1 : 0,
        settings.captureQuality,
        settings.stabilityDurationMs,
        settings.blurThreshold,
        settings.brightnessMin,
        settings.brightnessMax,
      ]
    );
    log.debug('Scanner settings updated');
  }
}

export const scannerSettingsRepository = new ScannerSettingsRepository();
