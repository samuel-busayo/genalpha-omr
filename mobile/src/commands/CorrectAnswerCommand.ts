// ============================================================
// CorrectAnswerCommand — Override detected answer with examiner value
// ============================================================

import type { Command } from './Command';
import { reviewEngine } from '@/services/ReviewEngine';
import { useVisionStore } from '@/store/visionStore';
import type { AnswerRecord } from '@/types/workspace';

export interface CorrectAnswerPayload {
  answer: AnswerRecord;
  newAnswer: string;
  examinerId: string;
  reason?: string;
}

export class CorrectAnswerCommand implements Command<AnswerRecord, CorrectAnswerPayload> {
  async execute({ answer, newAnswer, examinerId, reason }: CorrectAnswerPayload): Promise<AnswerRecord> {
    const updated = await reviewEngine.correctAnswer(answer, newAnswer, examinerId, reason);
    useVisionStore.getState().updateAnswer(updated);
    return updated;
  }
}

export const correctAnswerCommand = new CorrectAnswerCommand();
