// ============================================================
// CaptureWorkflow — Manages capture execution (auto vs manual)
// ============================================================

import type { CameraView } from 'expo-camera';
import { captureImageCommand } from '@/commands/CaptureImageCommand';
import { retakeImageCommand } from '@/commands/RetakeImageCommand';
import type { CaptureMethod, ScanAttempt } from '@/types/workspace';
import { logger } from '@/utils/logger';

const log = logger.create('CaptureWorkflow');

export class CaptureWorkflow {
  async triggerCapture(cameraRef: CameraView | null, method: CaptureMethod): Promise<ScanAttempt | null> {
    log.info('Triggering capture in workflow', { method });
    const result = await captureImageCommand.execute({ cameraRef, method });
    return result?.attempt ?? null;
  }

  async retake(): Promise<void> {
    await retakeImageCommand.execute();
    log.info('Retake executed in workflow');
  }
}

export const captureWorkflow = new CaptureWorkflow();
