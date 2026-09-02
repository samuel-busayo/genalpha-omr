// ============================================================
// ScoringEngine — Calculate correct, wrong, voided, total score & percentage
// ============================================================

import { scoreRepository } from '@/database/repositories/ScoreRepository';
import { eventBus, EVENT_TYPES } from '@/events';
import { logger } from '@/utils/logger';
import type { VisionResult, AnswerRecord, ScoreRecord } from '@/types/workspace';
import * as Crypto from 'expo-crypto';

const log = logger.create('ScoringEngine');

export class ScoringEngine {
  /**
   * Calculate score for a vision result.
   * Compares detected/corrected answers against answer key pattern.
   */
  async calculateScore(
    result: VisionResult,
    answers: AnswerRecord[],
    answerKey?: Record<number, string>
  ): Promise<ScoreRecord> {
    const totalQuestions = result.questionCount;
    let answered = 0;
    let correct = 0;
    let wrong = 0;
    let voided = 0;

    for (const ans of answers) {
      if (ans.reviewState === 'voided') {
        voided++;
        continue;
      }

      const activeAnswer = ans.correctedAnswer ?? ans.detectedAnswer;

      if (!activeAnswer || ans.state === 'empty') {
        // Unanswered
        continue;
      }

      answered++;

      if (answerKey) {
        const expected = answerKey[ans.questionNumber];
        if (expected && activeAnswer.toUpperCase() === expected.toUpperCase()) {
          correct++;
        } else {
          wrong++;
        }
      } else {
        // Fallback default evaluation: non-problem answers are marked correct
        if (ans.state === 'filled' || ans.reviewState === 'corrected' || ans.reviewState === 'accepted') {
          correct++;
        } else {
          wrong++;
        }
      }
    }

    const score = correct;
    const maxScore = totalQuestions;
    const percentage = totalQuestions > 0 ? Math.round((correct / totalQuestions) * 100 * 10) / 10 : 0;

    const id = await Crypto.randomUUID();
    const scoreRecord: ScoreRecord = {
      id,
      resultId: result.id,
      studentId: result.studentId,
      packageId: result.packageId,
      totalQuestions,
      answered,
      correct,
      wrong,
      voided,
      score,
      maxScore,
      percentage,
      calculatedAt: Date.now(),
    };

    await scoreRepository.saveScore(scoreRecord);
    eventBus.publish(EVENT_TYPES.SCORE_CALCULATED, { resultId: result.id, score, percentage });

    log.info('Score calculated', { resultId: result.id, score, percentage });
    return scoreRecord;
  }
}

export const scoringEngine = new ScoringEngine();
