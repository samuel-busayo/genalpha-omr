// ============================================================
// ReviewWorkflow — Interactive review session orchestration
// ============================================================

import { acceptRecognitionCommand } from '@/commands/AcceptRecognitionCommand';
import { correctAnswerCommand } from '@/commands/CorrectAnswerCommand';
import { completeReviewCommand } from '@/commands/CompleteReviewCommand';
import { reviewEngine } from '@/services/ReviewEngine';
import type { AnswerRecord, VisionResult } from '@/types/workspace';
import { logger } from '@/utils/logger';

const log = logger.create('ReviewWorkflow');

export class ReviewWorkflow {
  async acceptAnswer(answer: AnswerRecord): Promise<AnswerRecord> {
    return acceptRecognitionCommand.execute(answer);
  }

  async correctAnswer(answer: AnswerRecord, newAnswer: string, examinerId: string, reason?: string): Promise<AnswerRecord> {
    return correctAnswerCommand.execute({ answer, newAnswer, examinerId, reason });
  }

  async voidAnswer(answer: AnswerRecord): Promise<AnswerRecord> {
    return reviewEngine.voidAnswer(answer);
  }

  async completeReview(result: VisionResult, examinerId: string): Promise<VisionResult> {
    log.info('Completing review workflow', { resultId: result.id, examinerId });
    return completeReviewCommand.execute({ result, examinerId });
  }
}

export const reviewWorkflow = new ReviewWorkflow();
