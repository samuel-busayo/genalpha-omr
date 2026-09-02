// ============================================================
// ToggleAutoCaptureCommand — Toggle automatic document shutter mode
// ============================================================

import type { Command } from './Command';
import { cameraManager } from '@/services/CameraManager';
import { useScannerStore } from '@/store/scannerStore';

export class ToggleAutoCaptureCommand implements Command<boolean, void> {
  async execute(): Promise<boolean> {
    const isAuto = await cameraManager.toggleAutoCapture();
    useScannerStore.getState().setAutoCapture(isAuto);
    return isAuto;
  }
}

export const toggleAutoCaptureCommand = new ToggleAutoCaptureCommand();
