// ============================================================
// ToggleTorchCommand — Toggle continuous LED torch
// ============================================================

import type { Command } from './Command';
import { cameraManager } from '@/services/CameraManager';
import { useScannerStore } from '@/store/scannerStore';

export class ToggleTorchCommand implements Command<boolean, void> {
  async execute(): Promise<boolean> {
    const isTorch = await cameraManager.toggleTorch();
    useScannerStore.getState().setTorch(isTorch);
    useScannerStore.getState().setFlashMode(isTorch ? 'torch' : 'off');
    return isTorch;
  }
}

export const toggleTorchCommand = new ToggleTorchCommand();
