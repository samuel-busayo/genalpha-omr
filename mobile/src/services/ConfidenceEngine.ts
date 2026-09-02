// ============================================================
// ConfidenceEngine — Categorize answer recognition confidence & heatmap levels
// ============================================================

import type { AnswerRecord } from '@/types/workspace';

export type ConfidenceCategory = 'high' | 'medium' | 'low' | 'problem';
export type HeatmapColor = 'green' | 'amber' | 'red';

export interface ConfidenceAssessment {
  category: ConfidenceCategory;
  heatmapColor: HeatmapColor;
  requiresReview: boolean;
}

export class ConfidenceEngine {
  assess(answer: AnswerRecord): ConfidenceAssessment {
    const { confidence, state } = answer;

    if (state === 'double_filled' || state === 'unreadable') {
      return { category: 'problem', heatmapColor: 'red', requiresReview: true };
    }

    if (state === 'smudged' || confidence < 0.70) {
      return { category: 'low', heatmapColor: 'amber', requiresReview: true };
    }

    if (confidence < 0.85) {
      return { category: 'medium', heatmapColor: 'amber', requiresReview: false };
    }

    return { category: 'high', heatmapColor: 'green', requiresReview: false };
  }

  getProblematicAnswers(answers: AnswerRecord[]): AnswerRecord[] {
    return answers.filter((a) => this.assess(a).requiresReview);
  }
}

export const confidenceEngine = new ConfidenceEngine();
