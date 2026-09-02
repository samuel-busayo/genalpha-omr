// ============================================================
// ScanSessionRepository — SQLite persistence for scanner sessions
// ============================================================

import { BaseRepository } from './BaseRepository';
import { logger } from '@/utils/logger';
import type { ScanSession, ScanSessionState } from '@/types/workspace';

const log = logger.create('ScanSessionRepository');

interface ScanSessionRow {
  id: string;
  student_id: string;
  package_id: string;
  marking_session_id: string | null;
  state: ScanSessionState;
  started_at: number;
  completed_at: number | null;
  attempt_count: number;
  best_attempt_id: string | null;
  qr_payload_json: string | null;
}

function mapRowToSession(row: ScanSessionRow): ScanSession {
  return {
    id: row.id,
    studentId: row.student_id,
    packageId: row.package_id,
    markingSessionId: row.marking_session_id ?? undefined,
    state: row.state,
    startedAt: row.started_at,
    completedAt: row.completed_at ?? undefined,
    attemptCount: row.attempt_count,
    bestAttemptId: row.best_attempt_id ?? undefined,
    qrPayload: row.qr_payload_json ? JSON.parse(row.qr_payload_json) : undefined,
  };
}

export class ScanSessionRepository extends BaseRepository {
  async save(session: ScanSession): Promise<void> {
    await this.execute(
      `INSERT OR REPLACE INTO scan_sessions (
        id, student_id, package_id, marking_session_id, state,
        started_at, completed_at, attempt_count, best_attempt_id, qr_payload_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        session.id,
        session.studentId,
        session.packageId,
        session.markingSessionId ?? null,
        session.state,
        session.startedAt,
        session.completedAt ?? null,
        session.attemptCount,
        session.bestAttemptId ?? null,
        session.qrPayload ? JSON.stringify(session.qrPayload) : null,
      ]
    );
    log.debug('Scan session saved', { id: session.id, state: session.state });
  }

  async getById(id: string): Promise<ScanSession | null> {
    const row = await this.queryFirst<ScanSessionRow>(
      'SELECT * FROM scan_sessions WHERE id = ?',
      [id]
    );
    return row ? mapRowToSession(row) : null;
  }

  async getByStudentId(studentId: string): Promise<ScanSession | null> {
    const row = await this.queryFirst<ScanSessionRow>(
      'SELECT * FROM scan_sessions WHERE student_id = ? ORDER BY started_at DESC LIMIT 1',
      [studentId]
    );
    return row ? mapRowToSession(row) : null;
  }

  async updateState(id: string, state: ScanSessionState, extra?: Partial<ScanSession>): Promise<void> {
    const now = Date.now();
    await this.execute(
      `UPDATE scan_sessions
       SET state = ?,
           completed_at = COALESCE(?, completed_at),
           attempt_count = COALESCE(?, attempt_count),
           best_attempt_id = COALESCE(?, best_attempt_id),
           qr_payload_json = COALESCE(?, qr_payload_json)
       WHERE id = ?`,
      [
        state,
        extra?.completedAt ?? (state === 'completed' ? now : null),
        extra?.attemptCount ?? null,
        extra?.bestAttemptId ?? null,
        extra?.qrPayload ? JSON.stringify(extra.qrPayload) : null,
        id,
      ]
    );
    log.info('Scan session state updated', { id, state });
  }
}

export const scanSessionRepository = new ScanSessionRepository();
