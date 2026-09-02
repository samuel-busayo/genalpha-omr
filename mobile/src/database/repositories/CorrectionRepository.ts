// ============================================================
// CorrectionRepository — SQLite persistence for examiner answer corrections
// ============================================================

import { BaseRepository } from './BaseRepository';
import { logger } from '@/utils/logger';
import type { CorrectionRecord } from '@/types/workspace';
import * as Crypto from 'expo-crypto';

const log = logger.create('CorrectionRepository');

interface CorrectionRow {
  id: string;
  result_id: string;
  question_number: number;
  original_answer: string | null;
  corrected_answer: string;
  examiner_id: string;
  timestamp: number;
  reason: string | null;
}

function mapRowToCorrection(row: CorrectionRow): CorrectionRecord {
  return {
    id: row.id,
    resultId: row.result_id,
    questionNumber: row.question_number,
    originalAnswer: row.original_answer,
    correctedAnswer: row.corrected_answer,
    examinerId: row.examiner_id,
    timestamp: row.timestamp,
    reason: row.reason ?? undefined,
  };
}

export class CorrectionRepository extends BaseRepository {
  async recordCorrection(
    resultId: string,
    questionNumber: number,
    originalAnswer: string | null,
    correctedAnswer: string,
    examinerId: string,
    reason?: string
  ): Promise<CorrectionRecord> {
    const id = await Crypto.randomUUID();
    const timestamp = Date.now();

    const correction: CorrectionRecord = {
      id,
      resultId,
      questionNumber,
      originalAnswer,
      correctedAnswer,
      examinerId,
      timestamp,
      reason,
    };

    await this.execute(
      `INSERT INTO corrections (
        id, result_id, question_number, original_answer, corrected_answer, examiner_id, timestamp, reason
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, resultId, questionNumber, originalAnswer, correctedAnswer, examinerId, timestamp, reason ?? null]
    );

    log.info('Correction recorded', { resultId, questionNumber, correctedAnswer });
    return correction;
  }

  async getCorrectionsForResult(resultId: string): Promise<CorrectionRecord[]> {
    const rows = await this.queryAll<CorrectionRow>(
      'SELECT * FROM corrections WHERE result_id = ? ORDER BY timestamp ASC',
      [resultId]
    );
    return rows.map(mapRowToCorrection);
  }
}

export const correctionRepository = new CorrectionRepository();
