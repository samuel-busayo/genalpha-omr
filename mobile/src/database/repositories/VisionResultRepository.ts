// ============================================================
// VisionResultRepository — SQLite persistence for Vision results & answers
// ============================================================

import { BaseRepository } from './BaseRepository';
import { logger } from '@/utils/logger';
import type { VisionResult, AnswerRecord, VisionProviderType, AnswerState, ReviewState } from '@/types/workspace';

const log = logger.create('VisionResultRepository');

interface VisionResultRow {
  id: string;
  scan_session_id: string;
  student_id: string;
  package_id: string;
  provider: VisionProviderType;
  analysis_started_at: number;
  analysis_completed_at: number;
  processing_time_ms: number;
  overall_confidence: number;
  warning_count: number;
  warnings_json: string | null;
  is_reviewed: number;
  question_count: number;
  image_path: string;
  enhanced_image_path: string | null;
}

interface AnswerRecordRow {
  id: string;
  result_id: string;
  question_number: number;
  detected_answer: string | null;
  state: AnswerState;
  confidence: number;
  review_state: ReviewState;
  corrected_answer: string | null;
  corrected_by: string | null;
  corrected_at: number | null;
  correction_reason: string | null;
  bbox_json: string | null;
}

function mapRowToResult(row: VisionResultRow): VisionResult {
  return {
    id: row.id,
    scanSessionId: row.scan_session_id,
    studentId: row.student_id,
    packageId: row.package_id,
    provider: row.provider,
    analysisStartedAt: row.analysis_started_at,
    analysisCompletedAt: row.analysis_completed_at,
    processingTimeMs: row.processing_time_ms,
    overallConfidence: row.overall_confidence,
    warningCount: row.warning_count,
    warnings: row.warnings_json ? JSON.parse(row.warnings_json) : [],
    isReviewed: row.is_reviewed === 1,
    questionCount: row.question_count,
    imagePath: row.image_path,
    enhancedImagePath: row.enhanced_image_path ?? undefined,
  };
}

function mapRowToAnswer(row: AnswerRecordRow): AnswerRecord {
  return {
    id: row.id,
    resultId: row.result_id,
    questionNumber: row.question_number,
    detectedAnswer: row.detected_answer,
    state: row.state,
    confidence: row.confidence,
    reviewState: row.review_state,
    correctedAnswer: row.corrected_answer ?? undefined,
    correctedBy: row.corrected_by ?? undefined,
    correctedAt: row.corrected_at ?? undefined,
    correctionReason: row.correction_reason ?? undefined,
    bbox: row.bbox_json ? JSON.parse(row.bbox_json) : undefined,
  };
}

export class VisionResultRepository extends BaseRepository {
  async saveResult(result: VisionResult): Promise<void> {
    await this.transaction(async () => {
      await this.execute(
        `INSERT OR REPLACE INTO vision_results (
          id, scan_session_id, student_id, package_id, provider,
          analysis_started_at, analysis_completed_at, processing_time_ms,
          overall_confidence, warning_count, warnings_json, is_reviewed,
          question_count, image_path, enhanced_image_path
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          result.id,
          result.scanSessionId,
          result.studentId,
          result.packageId,
          result.provider,
          result.analysisStartedAt,
          result.analysisCompletedAt,
          result.processingTimeMs,
          result.overallConfidence,
          result.warningCount,
          JSON.stringify(result.warnings || []),
          result.isReviewed ? 1 : 0,
          result.questionCount,
          result.imagePath,
          result.enhancedImagePath ?? null,
        ]
      );

      if (result.answers && result.answers.length > 0) {
        for (const ans of result.answers) {
          await this.saveAnswer(ans);
        }
      }
    });

    log.debug('Vision result saved', { id: result.id });
  }

  async saveAnswer(ans: AnswerRecord): Promise<void> {
    await this.execute(
      `INSERT OR REPLACE INTO answer_records (
        id, result_id, question_number, detected_answer, state,
        confidence, review_state, corrected_answer, corrected_by,
        corrected_at, correction_reason, bbox_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        ans.id,
        ans.resultId,
        ans.questionNumber,
        ans.detectedAnswer,
        ans.state,
        ans.confidence,
        ans.reviewState,
        ans.correctedAnswer ?? null,
        ans.correctedBy ?? null,
        ans.correctedAt ?? null,
        ans.correctionReason ?? null,
        ans.bbox ? JSON.stringify(ans.bbox) : null,
      ]
    );
  }

  async getById(id: string): Promise<VisionResult | null> {
    const row = await this.queryFirst<VisionResultRow>(
      'SELECT * FROM vision_results WHERE id = ?',
      [id]
    );
    if (!row) return null;

    const result = mapRowToResult(row);
    result.answers = await this.getAnswersForResult(id);
    return result;
  }

  async getAnswersForResult(resultId: string): Promise<AnswerRecord[]> {
    const rows = await this.queryAll<AnswerRecordRow>(
      'SELECT * FROM answer_records WHERE result_id = ? ORDER BY question_number ASC',
      [resultId]
    );
    return rows.map(mapRowToAnswer);
  }

  async markReviewed(id: string): Promise<void> {
    await this.execute('UPDATE vision_results SET is_reviewed = 1 WHERE id = ?', [id]);
  }
}

export const visionResultRepository = new VisionResultRepository();
