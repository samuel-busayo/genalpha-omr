// ============================================================
// MockVisionProvider — Deterministic seed-based OMR answer recognition
// ============================================================

import type { IVisionProvider, VisionAnalysisParams } from './IVisionProvider';
import type { VisionResult, AnswerRecord, AnswerState, VisionProviderType } from '@/types/workspace';
import { logger } from '@/utils/logger';
import * as Crypto from 'expo-crypto';

const log = logger.create('MockVisionProvider');

const OPTIONS = ['A', 'B', 'C', 'D'];

export class MockVisionProvider implements IVisionProvider {
  readonly providerType: VisionProviderType = 'mock';

  isAvailable(): boolean {
    return true;
  }

  async analyze(params: VisionAnalysisParams): Promise<VisionResult> {
    const startTime = Date.now();
    const resultId = await Crypto.randomUUID();
    const answers: AnswerRecord[] = [];
    const warnings: string[] = [];

    let totalConfidence = 0;

    for (let q = 1; q <= params.questionCount; q++) {
      const answerId = await Crypto.randomUUID();

      // Deterministic simulation based on question number & student ID hash
      const randSeed = (q * 17 + params.studentId.length * 31) % 100;

      let state: AnswerState = 'filled';
      let detectedAnswer: string | null = OPTIONS[(q - 1) % 4];
      let confidence = 0.95;

      if (randSeed > 92) {
        state = 'double_filled';
        detectedAnswer = 'A,B';
        confidence = 0.45;
        warnings.push(`Q${q}: Multiple bubbles marked`);
      } else if (randSeed > 86) {
        state = 'unreadable';
        detectedAnswer = null;
        confidence = 0.30;
        warnings.push(`Q${q}: Unreadable bubble mark`);
      } else if (randSeed > 80) {
        state = 'empty';
        detectedAnswer = null;
        confidence = 0.98;
      } else if (randSeed > 72) {
        state = 'smudged';
        detectedAnswer = OPTIONS[(q) % 4];
        confidence = 0.65;
        warnings.push(`Q${q}: Smudged mark detected`);
      }

      totalConfidence += confidence;

      answers.push({
        id: answerId,
        resultId,
        questionNumber: q,
        detectedAnswer,
        state,
        confidence,
        reviewState: 'pending',
        bbox: {
          x: 100 + (q % 5) * 50,
          y: 200 + Math.floor(q / 5) * 30,
          width: 24,
          height: 24,
        },
      });
    }

    const overallConfidence = Math.round((totalConfidence / params.questionCount) * 100) / 100;
    const processingTimeMs = Date.now() - startTime;

    log.info('MockVisionProvider analysis completed', {
      resultId,
      questionCount: params.questionCount,
      overallConfidence,
      warningCount: warnings.length,
    });

    return {
      id: resultId,
      scanSessionId: params.scanSessionId,
      studentId: params.studentId,
      packageId: params.packageId,
      provider: 'mock',
      analysisStartedAt: startTime,
      analysisCompletedAt: Date.now(),
      processingTimeMs,
      overallConfidence,
      warningCount: warnings.length,
      warnings,
      isReviewed: false,
      questionCount: params.questionCount,
      imagePath: params.imagePath,
      enhancedImagePath: params.enhancedImagePath,
      answers,
    };
  }
}

export const mockVisionProvider = new MockVisionProvider();
