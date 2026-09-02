// ============================================================
// RetakeImageCommand — Discard captured image and return to camera preview
// ============================================================

import type { Command } from './Command';
import { cameraSession } from '@/services/CameraSession';
import { useCaptureStore } from '@/store/captureStore';
import { useScannerStore } from '@/store/scannerStore';

export class RetakeImageCommand implements Command<void, void> {
  async execute(): Promise<void> {
    useCaptureStore.getState().clear();
    await cameraSession.transitionState('ready');
    useScannerStore.getState().setSessionState('ready');
  }
}

export const retakeImageCommand = new RetakeImageCommand();
