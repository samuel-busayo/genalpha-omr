// ============================================================
// ScoringEngine.test.ts — Unit tests for ScoringEngine
// ============================================================

import { ScoringEngine } from '@/services/ScoringEngine';
import type { VisionResult, AnswerRecord } from '@/types/workspace';

jest.mock('@/database/repositories/ScoreRepository', () => ({
  scoreRepository: { saveScore: jest.fn() },
}));

describe('ScoringEngine', () => {
  let engine: ScoringEngine;

  beforeEach(() => {
    engine = new ScoringEngine();
  });

  it('calculates score percentage correctly based on answer key', async () => {
    const result: VisionResult = {
      id: 'res-1',
      scanSessionId: 'sess-1',
      studentId: 'std-1',
      packageId: 'pkg-1',
      provider: 'mock',
      analysisStartedAt: Date.now(),
      analysisCompletedAt: Date.now(),
      processingTimeMs: 100,
      overallConfidence: 0.9,
      warningCount: 0,
      warnings: [],
      isReviewed: false,
      questionCount: 4,
      imagePath: 'file://omr.jpg',
    };

    const answers: AnswerRecord[] = [
      { id: '1', resultId: 'res-1', questionNumber: 1, detectedAnswer: 'A', state: 'filled', confidence: 0.9, reviewState: 'accepted' },
      { id: '2', resultId: 'res-1', questionNumber: 2, detectedAnswer: 'B', state: 'filled', confidence: 0.9, reviewState: 'accepted' },
      { id: '3', resultId: 'res-1', questionNumber: 3, detectedAnswer: 'C', state: 'filled', confidence: 0.9, reviewState: 'accepted' },
      { id: '4', resultId: 'res-1', questionNumber: 4, detectedAnswer: 'D', state: 'filled', confidence: 0.9, reviewState: 'accepted' },
    ];

    const answerKey = { 1: 'A', 2: 'B', 3: 'C', 4: 'A' }; // 3/4 correct = 75%

    const score = await engine.calculateScore(result, answers, answerKey);
    expect(score.correct).toBe(3);
    expect(score.wrong).toBe(1);
    expect(score.percentage).toBe(75.0);
  });
});
