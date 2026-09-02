// ============================================================
// VisionEngine — Provider router & Vision analysis orchestrator
// ============================================================

import type { IVisionProvider, VisionAnalysisParams } from '@/domain/vision/IVisionProvider';
import { mockVisionProvider } from '@/domain/vision/MockVisionProvider';
import { openCVVisionProvider } from '@/domain/vision/OpenCVVisionProvider';
import { visionResultRepository } from '@/database/repositories/VisionResultRepository';
import { eventBus, EVENT_TYPES } from '@/events';
import { logger } from '@/utils/logger';
import type { VisionResult, VisionProviderType } from '@/types/workspace';

const log = logger.create('VisionEngine');

export class VisionEngine {
  private activeProviderType: VisionProviderType = 'mock';

  setProvider(providerType: VisionProviderType): void {
    this.activeProviderType = providerType;
    log.info('VisionEngine provider selected', { providerType });
  }

  getProvider(): IVisionProvider {
    switch (this.activeProviderType) {
      case 'opencv':
        return openCVVisionProvider;
      case 'mock':
      default:
        return mockVisionProvider;
    }
  }

  async processScan(params: VisionAnalysisParams): Promise<VisionResult> {
    const provider = this.getProvider();
    log.info('Vision analysis started', { provider: provider.providerType, studentId: params.studentId });

    try {
      const result = await provider.analyze(params);
      await visionResultRepository.saveResult(result);

      eventBus.publish(EVENT_TYPES.VISION_COMPLETED, {
        resultId: result.id,
        confidence: result.overallConfidence,
        warningCount: result.warningCount,
      });

      return result;
    } catch (err) {
      log.error('Vision analysis failed', err);
      eventBus.publish(EVENT_TYPES.VISION_FAILED, { scanSessionId: params.scanSessionId, error: String(err) });
      throw err;
    }
  }
}

export const visionEngine = new VisionEngine();
