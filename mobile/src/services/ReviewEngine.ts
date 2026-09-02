// ============================================================
// ReviewEngine — Interactive review operations: Accept, Correct, Clear, Void
// ============================================================

import { visionResultRepository } from '@/database/repositories/VisionResultRepository';
import { correctionRepository } from '@/database/repositories/CorrectionRepository';
import { scoringEngine } from './ScoringEngine';
import { eventBus, EVENT_TYPES } from '@/events';
import { logger } from '@/utils/logger';
import type { VisionResult, AnswerRecord } from '@/types/workspace';

const log = logger.create('ReviewEngine');

export class ReviewEngine {
  async acceptAnswer(answer: AnswerRecord): Promise<AnswerRecord> {
    const updated: AnswerRecord = {
      ...answer,
      reviewState: 'accepted',
    };
    await visionResultRepository.saveAnswer(updated);
    log.debug('Answer accepted', { questionNumber: answer.questionNumber });
    return updated;
  }

  async correctAnswer(
    answer: AnswerRecord,
    newAnswer: string,
    examinerId: string,
    reason?: string
  ): Promise<AnswerRecord> {
    const updated: AnswerRecord = {
      ...answer,
      reviewState: 'corrected',
      correctedAnswer: newAnswer,
      correctedBy: examinerId,
      correctedAt: Date.now(),
      correctionReason: reason,
    };

    await visionResultRepository.saveAnswer(updated);
    await correctionRepository.recordCorrection(
      answer.resultId,
      answer.questionNumber,
      answer.detectedAnswer,
      newAnswer,
      examinerId,
      reason
    );

    eventBus.publish(EVENT_TYPES.CORRECTION_MADE, {
      resultId: answer.resultId,
      questionNumber: answer.questionNumber,
      newAnswer,
    });

    log.info('Answer corrected', { questionNumber: answer.questionNumber, newAnswer });
    return updated;
  }

  async voidAnswer(answer: AnswerRecord): Promise<AnswerRecord> {
    const updated: AnswerRecord = {
      ...answer,
      reviewState: 'voided',
    };
    await visionResultRepository.saveAnswer(updated);
    log.info('Answer voided', { questionNumber: answer.questionNumber });
    return updated;
  }

  async completeReview(result: VisionResult, examinerId: string): Promise<VisionResult> {
    await visionResultRepository.markReviewed(result.id);
    const answers = await visionResultRepository.getAnswersForResult(result.id);
    await scoringEngine.calculateScore(result, answers);

    const updatedResult = { ...result, isReviewed: true };
    eventBus.publish(EVENT_TYPES.REVIEW_COMPLETED, { resultId: result.id, examinerId });
    log.info('Review completed', { resultId: result.id });
    return updatedResult;
  }
}

export const reviewEngine = new ReviewEngine();
