// ============================================================
// ResultIntegrityService — Deterministic SHA-256 result hashing & canonicalization
// ============================================================

import * as Crypto from 'expo-crypto';
import type { FinalizedResultItem } from '@/types/workspace';
import { logger } from '@/utils/logger';

const log = logger.create('ResultIntegrityService');

export interface CanonicalResultInput {
  packageId: string;
  examId: string;
  studentId: string;
  revision: number;
  score: number;
  percentage: number;
  questionCount: number;
  items: FinalizedResultItem[];
}

export class ResultIntegrityService {
  /**
   * Produce canonical JSON representation of result data.
   * Properties and item arrays are sorted deterministically to prevent order hash variance.
   */
  canonicalize(input: CanonicalResultInput): string {
    const sortedItems = [...input.items].sort((a, b) => a.questionNumber - b.questionNumber);

    const canonicalObj = {
      exam_id: input.examId,
      items: sortedItems.map((item) => ({
        bubble_state: item.bubbleState || null,
        confidence: Number(item.confidence.toFixed(4)),
        corrected_value: item.correctedValue || null,
        original_value: item.originalValue || null,
        question_number: item.questionNumber,
      })),
      package_id: input.packageId,
      percentage: Number(input.percentage.toFixed(2)),
      question_count: input.questionCount,
      revision: input.revision,
      score: input.score,
      student_id: input.studentId,
    };

    return JSON.stringify(canonicalObj);
  }

  /**
   * Compute deterministic SHA-256 checksum string.
   */
  async computeHash(input: CanonicalResultInput): Promise<string> {
    const canonicalString = this.canonicalize(input);
    const hash = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      canonicalString
    );
    log.debug('Result integrity hash computed', { studentId: input.studentId, revision: input.revision, hash });
    return hash;
  }

  /**
   * Verify whether a hash matches canonicalized input.
   */
  async verifyHash(input: CanonicalResultInput, expectedHash: string): Promise<boolean> {
    const computed = await this.computeHash(input);
    const matches = computed.toLowerCase() === expectedHash.toLowerCase();
    if (!matches) {
      log.warn('Hash verification mismatch', { computed, expectedHash });
    }
    return matches;
  }
}

export const resultIntegrityService = new ResultIntegrityService();
