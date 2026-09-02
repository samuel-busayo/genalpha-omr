// ============================================================
// RescanCommand — Discard vision analysis and open scanner for fresh attempt
// ============================================================

import type { Command } from './Command';
import { useVisionStore } from '@/store/visionStore';
import { useCaptureStore } from '@/store/captureStore';
import { useScannerStore } from '@/store/scannerStore';

export class RescanCommand implements Command<void, void> {
  async execute(): Promise<void> {
    useVisionStore.getState().setResult(null);
    useVisionStore.getState().setScore(null);
    useCaptureStore.getState().clear();
    useScannerStore.getState().setSessionState('ready');
  }
}

export const rescanCommand = new RescanCommand();
