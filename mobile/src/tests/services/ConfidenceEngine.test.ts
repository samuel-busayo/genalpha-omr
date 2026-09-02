// ============================================================
// ConfidenceEngine.test.ts — Unit tests for ConfidenceEngine
// ============================================================

import { ConfidenceEngine } from '@/services/ConfidenceEngine';
import type { AnswerRecord } from '@/types/workspace';

describe('ConfidenceEngine', () => {
  let engine: ConfidenceEngine;

  beforeEach(() => {
    engine = new ConfidenceEngine();
  });

  it('rates high confidence answers as green and no review needed', () => {
    const ans: AnswerRecord = {
      id: 'a1',
      resultId: 'r1',
      questionNumber: 1,
      detectedAnswer: 'A',
      state: 'filled',
      confidence: 0.95,
      reviewState: 'pending',
    };
    const assessment = engine.assess(ans);
    expect(assessment.category).toBe('high');
    expect(assessment.heatmapColor).toBe('green');
    expect(assessment.requiresReview).toBe(false);
  });

  it('rates double filled bubbles as problem and red', () => {
    const ans: AnswerRecord = {
      id: 'a2',
      resultId: 'r1',
      questionNumber: 2,
      detectedAnswer: 'A,B',
      state: 'double_filled',
      confidence: 0.4,
      reviewState: 'pending',
    };
    const assessment = engine.assess(ans);
    expect(assessment.category).toBe('problem');
    expect(assessment.heatmapColor).toBe('red');
    expect(assessment.requiresReview).toBe(true);
  });
});
