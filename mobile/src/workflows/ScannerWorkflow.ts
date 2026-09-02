// ============================================================
// ScannerWorkflow — High-level scanner session setup, frame processing, auto-capture
// ============================================================

import { startScannerCommand } from '@/commands/StartScannerCommand';
import { stopScannerCommand } from '@/commands/StopScannerCommand';
import { frameProcessor } from '@/services/FrameProcessor';
import { useScannerStore } from '@/store/scannerStore';
import { logger } from '@/utils/logger';

const log = logger.create('ScannerWorkflow');

export class ScannerWorkflow {
  async startScan(studentId: string, packageId: string, markingSessionId?: string): Promise<void> {
    await startScannerCommand.execute({ studentId, packageId, markingSessionId });
    log.info('Scanner workflow started', { studentId, packageId });
  }

  processFrame(): void {
    const metrics = frameProcessor.evaluateQuality();
    const isAcceptable = frameProcessor.isQualityAcceptable(metrics);
    useScannerStore.getState().setQualityMetrics(metrics, isAcceptable);
  }

  async stopScan(): Promise<void> {
    await stopScannerCommand.execute();
    log.info('Scanner workflow stopped');
  }
}

export const scannerWorkflow = new ScannerWorkflow();
