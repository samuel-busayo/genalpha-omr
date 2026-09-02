// ============================================================
// LightingAnalyzer — Environmental lighting, shadow & glare detection
// ============================================================

import type { ImageQualityMetrics } from '@/types/workspace';
import { logger } from '@/utils/logger';

const log = logger.create('LightingAnalyzer');

export interface LightingReport {
  isAcceptable: boolean;
  hasShadow: boolean;
  hasGlare: boolean;
  recommendation: 'ok' | 'turn_on_torch' | 'move_to_light' | 'reduce_glare';
}

export class LightingAnalyzer {
  analyzeLighting(metrics: ImageQualityMetrics): LightingReport {
    const hasGlare = metrics.brightness > 0.85;
    const isTooDark = metrics.brightness < 0.3;
    const hasShadow = metrics.contrast < 0.4 && metrics.brightness < 0.45;

    let recommendation: LightingReport['recommendation'] = 'ok';
    if (isTooDark) {
      recommendation = 'turn_on_torch';
    } else if (hasGlare) {
      recommendation = 'reduce_glare';
    } else if (hasShadow) {
      recommendation = 'move_to_light';
    }

    const isAcceptable = !isTooDark && !hasGlare;

    log.debug('Lighting report evaluated', { recommendation, isAcceptable });
    return {
      isAcceptable,
      hasShadow,
      hasGlare,
      recommendation,
    };
  }
}

export const lightingAnalyzer = new LightingAnalyzer();
