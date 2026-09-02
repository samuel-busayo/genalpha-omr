// ============================================================
// FrameProcessor.test.ts — Unit tests for live frame quality evaluation
// ============================================================

import { FrameProcessor } from '@/services/FrameProcessor';

describe('FrameProcessor', () => {
  let processor: FrameProcessor;

  beforeEach(() => {
    processor = new FrameProcessor();
  });

  it('evaluates frame quality metrics with expected properties', () => {
    const metrics = processor.evaluateQuality(0.5);
    expect(metrics).toHaveProperty('blurScore');
    expect(metrics).toHaveProperty('brightness');
    expect(metrics).toHaveProperty('rotation');
    expect(metrics).toHaveProperty('perspectiveScore');
    expect(metrics).toHaveProperty('allCornersVisible');
    expect(metrics).toHaveProperty('isStable');
  });

  it('correctly accepts metrics meeting quality thresholds', () => {
    const acceptable = {
      blurScore: 0.8,
      brightness: 0.6,
      contrast: 0.8,
      rotation: 0,
      perspectiveScore: 0.9,
      allCornersVisible: true,
      isStable: true,
      occupancyPercent: 80,
    };
    expect(processor.isQualityAcceptable(acceptable)).toBe(true);
  });

  it('rejects metrics below blur threshold', () => {
    const blurry = {
      blurScore: 0.3,
      brightness: 0.6,
      contrast: 0.8,
      rotation: 0,
      perspectiveScore: 0.9,
      allCornersVisible: true,
      isStable: false,
      occupancyPercent: 80,
    };
    expect(processor.isQualityAcceptable(blurry)).toBe(false);
  });
});
