// ============================================================
// ScanAttemptRepository — SQLite persistence for scanner attempts
// ============================================================

import { BaseRepository } from './BaseRepository';
import { logger } from '@/utils/logger';
import type { ScanAttempt, CaptureMethod } from '@/types/workspace';

const log = logger.create('ScanAttemptRepository');

interface ScanAttemptRow {
  id: string;
  scan_session_id: string;
  attempt_number: number;
  timestamp: number;
  capture_time_ms: number;
  blur_score: number;
  brightness: number;
  rotation: number;
  perspective_score: number;
  processing_time_ms: number;
  capture_method: CaptureMethod;
  outcome: 'success' | 'failed' | 'retake';
  image_path: string | null;
  enhanced_image_path: string | null;
}

function mapRowToAttempt(row: ScanAttemptRow): ScanAttempt {
  return {
    id: row.id,
    scanSessionId: row.scan_session_id,
    attemptNumber: row.attempt_number,
    timestamp: row.timestamp,
    captureTimeMs: row.capture_time_ms,
    blurScore: row.blur_score,
    brightness: row.brightness,
    rotation: row.rotation,
    perspectiveScore: row.perspective_score,
    processingTimeMs: row.processing_time_ms,
    captureMethod: row.capture_method,
    outcome: row.outcome,
    imagePath: row.image_path ?? undefined,
    enhancedImagePath: row.enhanced_image_path ?? undefined,
  };
}

export class ScanAttemptRepository extends BaseRepository {
  async save(attempt: ScanAttempt): Promise<void> {
    await this.execute(
      `INSERT OR REPLACE INTO scan_attempts (
        id, scan_session_id, attempt_number, timestamp, capture_time_ms,
        blur_score, brightness, rotation, perspective_score, processing_time_ms,
        capture_method, outcome, image_path, enhanced_image_path
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        attempt.id,
        attempt.scanSessionId,
        attempt.attemptNumber,
        attempt.timestamp,
        attempt.captureTimeMs,
        attempt.blurScore,
        attempt.brightness,
        attempt.rotation,
        attempt.perspectiveScore,
        attempt.processingTimeMs,
        attempt.captureMethod,
        attempt.outcome,
        attempt.imagePath ?? null,
        attempt.enhancedImagePath ?? null,
      ]
    );
    log.debug('Scan attempt saved', { id: attempt.id, attemptNumber: attempt.attemptNumber });
  }

  async getById(id: string): Promise<ScanAttempt | null> {
    const row = await this.queryFirst<ScanAttemptRow>(
      'SELECT * FROM scan_attempts WHERE id = ?',
      [id]
    );
    return row ? mapRowToAttempt(row) : null;
  }

  async getAttemptsForSession(sessionId: string): Promise<ScanAttempt[]> {
    const rows = await this.queryAll<ScanAttemptRow>(
      'SELECT * FROM scan_attempts WHERE scan_session_id = ? ORDER BY attempt_number ASC',
      [sessionId]
    );
    return rows.map(mapRowToAttempt);
  }
}

export const scanAttemptRepository = new ScanAttemptRepository();
