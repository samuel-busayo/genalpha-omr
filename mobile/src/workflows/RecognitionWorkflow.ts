// ============================================================
// RecognitionWorkflow — High-level recognition orchestration
// ============================================================

import { analyzeImageCommand, AnalyzeImagePayload } from '@/commands/AnalyzeImageCommand';
import type { VisionResult } from '@/types/workspace';
import { logger } from '@/utils/logger';

const log = logger.create('RecognitionWorkflow');

export class RecognitionWorkflow {
  async runRecognition(payload: AnalyzeImagePayload): Promise<VisionResult> {
    log.info('Running recognition workflow', { scanSessionId: payload.scanSessionId, studentId: payload.studentId });
    return analyzeImageCommand.execute(payload);
  }
}

export const recognitionWorkflow = new RecognitionWorkflow();
