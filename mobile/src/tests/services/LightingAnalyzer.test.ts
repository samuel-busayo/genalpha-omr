// ============================================================
// LightingAnalyzer.test.ts — Unit tests for lighting feedback
// ============================================================

import { LightingAnalyzer } from '@/services/LightingAnalyzer';

describe('LightingAnalyzer', () => {
  let analyzer: LightingAnalyzer;

  beforeEach(() => {
    analyzer = new LightingAnalyzer();
  });

  it('recommends torch on when environment is too dark', () => {
    const report = analyzer.analyzeLighting({
      blurScore: 0.8,
      brightness: 0.15,
      contrast: 0.4,
      rotation: 0,
      perspectiveScore: 0.9,
      allCornersVisible: true,
      isStable: true,
      occupancyPercent: 80,
    });
    expect(report.recommendation).toBe('turn_on_torch');
    expect(report.isAcceptable).toBe(false);
  });

  it('recommends reducing glare when environment is overexposed', () => {
    const report = analyzer.analyzeLighting({
      blurScore: 0.8,
      brightness: 0.95,
      contrast: 0.4,
      rotation: 0,
      perspectiveScore: 0.9,
      allCornersVisible: true,
      isStable: true,
      occupancyPercent: 80,
    });
    expect(report.recommendation).toBe('reduce_glare');
    expect(report.isAcceptable).toBe(false);
  });

  it('returns ok for normal balanced lighting', () => {
    const report = analyzer.analyzeLighting({
      blurScore: 0.8,
      brightness: 0.6,
      contrast: 0.8,
      rotation: 0,
      perspectiveScore: 0.9,
      allCornersVisible: true,
      isStable: true,
      occupancyPercent: 80,
    });
    expect(report.recommendation).toBe('ok');
    expect(report.isAcceptable).toBe(true);
  });
});
