// ============================================================
// EnhancementWorkflow — Orchestrates post-capture image enhancement
// ============================================================

import { imageEnhancementService, EnhancementResult } from '@/services/ImageEnhancementService';
import { logger } from '@/utils/logger';

const log = logger.create('EnhancementWorkflow');

export class EnhancementWorkflow {
  async processImage(originalPath: string): Promise<EnhancementResult> {
    log.info('Running image enhancement workflow', { originalPath });
    return imageEnhancementService.enhanceImage(originalPath);
  }
}

export const enhancementWorkflow = new EnhancementWorkflow();
