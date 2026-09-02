// ============================================================
// StopScannerCommand — Stop active camera scan session
// ============================================================

import type { Command } from './Command';
import { cameraSession } from '@/services/CameraSession';
import { useScannerStore } from '@/store/scannerStore';

export class StopScannerCommand implements Command<void, void> {
  async execute(): Promise<void> {
    await cameraSession.stopSession();
    useScannerStore.getState().setSessionState('idle');
  }
}

export const stopScannerCommand = new StopScannerCommand();
