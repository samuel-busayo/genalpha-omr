// ============================================================
// ScoreRepository — SQLite persistence for student evaluation scores
// ============================================================

import { BaseRepository } from './BaseRepository';
import { logger } from '@/utils/logger';
import type { ScoreRecord } from '@/types/workspace';

const log = logger.create('ScoreRepository');

interface ScoreRow {
  id: string;
  result_id: string;
  student_id: string;
  package_id: string;
  total_questions: number;
  answered: number;
  correct: number;
  wrong: number;
  voided: number;
  score: number;
  max_score: number;
  percentage: number;
  calculated_at: number;
}

function mapRowToScore(row: ScoreRow): ScoreRecord {
  return {
    id: row.id,
    resultId: row.result_id,
    studentId: row.student_id,
    packageId: row.package_id,
    totalQuestions: row.total_questions,
    answered: row.answered,
    correct: row.correct,
    wrong: row.wrong,
    voided: row.voided,
    score: row.score,
    maxScore: row.max_score,
    percentage: row.percentage,
    calculatedAt: row.calculated_at,
  };
}

export class ScoreRepository extends BaseRepository {
  async saveScore(score: ScoreRecord): Promise<void> {
    await this.execute(
      `INSERT OR REPLACE INTO score_records (
        id, result_id, student_id, package_id, total_questions,
        answered, correct, wrong, voided, score, max_score, percentage, calculated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        score.id,
        score.resultId,
        score.studentId,
        score.packageId,
        score.totalQuestions,
        score.answered,
        score.correct,
        score.wrong,
        score.voided,
        score.score,
        score.maxScore,
        score.percentage,
        score.calculatedAt,
      ]
    );

    log.info('Score record saved', { resultId: score.resultId, score: score.score, percentage: score.percentage });
  }

  async getByResultId(resultId: string): Promise<ScoreRecord | null> {
    const row = await this.queryFirst<ScoreRow>(
      'SELECT * FROM score_records WHERE result_id = ?',
      [resultId]
    );
    return row ? mapRowToScore(row) : null;
  }
}

export const scoreRepository = new ScoreRepository();
