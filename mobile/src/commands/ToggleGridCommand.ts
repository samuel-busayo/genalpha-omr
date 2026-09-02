// ============================================================
// ToggleGridCommand — Toggle alignment grid overlay
// ============================================================

import type { Command } from './Command';
import { cameraManager } from '@/services/CameraManager';
import { useScannerStore } from '@/store/scannerStore';

export class ToggleGridCommand implements Command<boolean, void> {
  async execute(): Promise<boolean> {
    const isGrid = await cameraManager.toggleGrid();
    useScannerStore.getState().setGrid(isGrid);
    return isGrid;
  }
}

export const toggleGridCommand = new ToggleGridCommand();
