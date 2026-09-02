// ============================================================
// CaptureImageCommand — Execute shutter capture action
// ============================================================

import type { Command } from './Command';
import type { CameraView } from 'expo-camera';
import { captureController, CaptureResult } from '@/services/CaptureController';
import { useScannerStore } from '@/store/scannerStore';
import { useCaptureStore } from '@/store/captureStore';
import type { CaptureMethod } from '@/types/workspace';

export interface CaptureImagePayload {
  cameraRef: CameraView | null;
  method: CaptureMethod;
}

export class CaptureImageCommand implements Command<CaptureResult | null, CaptureImagePayload> {
  async execute({ cameraRef, method }: CaptureImagePayload): Promise<CaptureResult | null> {
    const qualityMetrics = useScannerStore.getState().qualityMetrics || {
      blurScore: 0.8,
      brightness: 0.6,
      contrast: 0.8,
      rotation: 0,
      perspectiveScore: 0.9,
      allCornersVisible: true,
      isStable: true,
      occupancyPercent: 80,
    };

    const res = await captureController.capture(cameraRef, method, qualityMetrics);
    if (res) {
      useCaptureStore.getState().setLatestAttempt(res.attempt);
    }
    return res;
  }
}

export const captureImageCommand = new CaptureImageCommand();
