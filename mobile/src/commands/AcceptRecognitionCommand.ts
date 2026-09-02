// ============================================================
// AcceptRecognitionCommand — Accept detected answer as valid
// ============================================================

import type { Command } from './Command';
import { reviewEngine } from '@/services/ReviewEngine';
import { useVisionStore } from '@/store/visionStore';
import type { AnswerRecord } from '@/types/workspace';

export class AcceptRecognitionCommand implements Command<AnswerRecord, AnswerRecord> {
  async execute(answer: AnswerRecord): Promise<AnswerRecord> {
    const updated = await reviewEngine.acceptAnswer(answer);
    useVisionStore.getState().updateAnswer(updated);
    return updated;
  }
}

export const acceptRecognitionCommand = new AcceptRecognitionCommand();
