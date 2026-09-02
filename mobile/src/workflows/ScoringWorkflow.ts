// ============================================================
// ScoringWorkflow — High-level scoring orchestration
// ============================================================

import { scoringEngine } from '@/services/ScoringEngine';
import type { VisionResult, AnswerRecord, ScoreRecord } from '@/types/workspace';
import { logger } from '@/utils/logger';

const log = logger.create('ScoringWorkflow');

export class ScoringWorkflow {
  async calculateScore(result: VisionResult, answers: AnswerRecord[], answerKey?: Record<number, string>): Promise<ScoreRecord> {
    log.info('Running scoring workflow', { resultId: result.id });
    return scoringEngine.calculateScore(result, answers, answerKey);
  }
}

export const scoringWorkflow = new ScoringWorkflow();
