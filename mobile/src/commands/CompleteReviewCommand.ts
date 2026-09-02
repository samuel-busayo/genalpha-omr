// ============================================================
// CompleteReviewCommand — Lock review and generate final score record
// ============================================================

import type { Command } from './Command';
import { reviewEngine } from '@/services/ReviewEngine';
import { useVisionStore } from '@/store/visionStore';
import type { VisionResult } from '@/types/workspace';

export interface CompleteReviewPayload {
  result: VisionResult;
  examinerId: string;
}

export class CompleteReviewCommand implements Command<VisionResult, CompleteReviewPayload> {
  async execute({ result, examinerId }: CompleteReviewPayload): Promise<VisionResult> {
    const updated = await reviewEngine.completeReview(result, examinerId);
    useVisionStore.getState().setResult(updated);
    return updated;
  }
}

export const completeReviewCommand = new CompleteReviewCommand();
