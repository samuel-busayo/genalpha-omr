// ============================================================
// CameraManager — Low-level camera configuration (flash, torch, lens, focus)
// ============================================================

import type { FlashMode } from '@/types/workspace';
import { scannerSettingsRepository } from '@/database/repositories/ScannerSettingsRepository';
import { logger } from '@/utils/logger';

const log = logger.create('CameraManager');

export class CameraManager {
  private currentFlashMode: FlashMode = 'off';
  private torchEnabled = false;
  private gridEnabled = false;
  private autoCaptureEnabled = true;

  async initialize(): Promise<void> {
    const settings = await scannerSettingsRepository.getSettings();
    this.currentFlashMode = settings.flashMode;
    this.torchEnabled = settings.flashMode === 'torch';
    this.gridEnabled = settings.gridEnabled;
    this.autoCaptureEnabled = settings.autoCaptureEnabled;
    log.info('CameraManager initialized', { flash: this.currentFlashMode, grid: this.gridEnabled });
  }

  async setFlashMode(mode: FlashMode): Promise<FlashMode> {
    this.currentFlashMode = mode;
    this.torchEnabled = mode === 'torch';
    const settings = await scannerSettingsRepository.getSettings();
    await scannerSettingsRepository.saveSettings({
      ...settings,
      flashMode: mode,
    });
    log.info('Flash mode set', { mode });
    return mode;
  }

  async toggleTorch(): Promise<boolean> {
    this.torchEnabled = !this.torchEnabled;
    this.currentFlashMode = this.torchEnabled ? 'torch' : 'off';
    const settings = await scannerSettingsRepository.getSettings();
    await scannerSettingsRepository.saveSettings({
      ...settings,
      flashMode: this.currentFlashMode,
    });
    log.info('Torch toggled', { torchEnabled: this.torchEnabled });
    return this.torchEnabled;
  }

  async toggleGrid(): Promise<boolean> {
    this.gridEnabled = !this.gridEnabled;
    const settings = await scannerSettingsRepository.getSettings();
    await scannerSettingsRepository.saveSettings({
      ...settings,
      gridEnabled: this.gridEnabled,
    });
    log.info('Grid toggled', { gridEnabled: this.gridEnabled });
    return this.gridEnabled;
  }

  async toggleAutoCapture(): Promise<boolean> {
    this.autoCaptureEnabled = !this.autoCaptureEnabled;
    const settings = await scannerSettingsRepository.getSettings();
    await scannerSettingsRepository.saveSettings({
      ...settings,
      autoCaptureEnabled: this.autoCaptureEnabled,
    });
    log.info('Auto capture toggled', { autoCaptureEnabled: this.autoCaptureEnabled });
    return this.autoCaptureEnabled;
  }

  getFlashMode(): FlashMode {
    return this.currentFlashMode;
  }

  isTorchOn(): boolean {
    return this.torchEnabled;
  }

  isGridOn(): boolean {
    return this.gridEnabled;
  }

  isAutoCaptureOn(): boolean {
    return this.autoCaptureEnabled;
  }
}

export const cameraManager = new CameraManager();
