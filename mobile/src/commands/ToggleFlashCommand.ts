// ============================================================
// ToggleFlashCommand — Cycle flash mode (auto -> on -> off -> torch)
// ============================================================

import type { Command } from './Command';
import { cameraManager } from '@/services/CameraManager';
import { useScannerStore } from '@/store/scannerStore';
import type { FlashMode } from '@/types/workspace';

export class ToggleFlashCommand implements Command<FlashMode, void> {
  async execute(): Promise<FlashMode> {
    const current = cameraManager.getFlashMode();
    const nextMode: FlashMode =
      current === 'off' ? 'auto' : current === 'auto' ? 'on' : current === 'on' ? 'torch' : 'off';

    const updated = await cameraManager.setFlashMode(nextMode);
    useScannerStore.getState().setFlashMode(updated);
    useScannerStore.getState().setTorch(updated === 'torch');
    return updated;
  }
}

export const toggleFlashCommand = new ToggleFlashCommand();
