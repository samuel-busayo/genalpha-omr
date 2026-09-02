// ============================================================
// MarkingSessionRepository — SQLite persistence for marking sessions + event ledger
// ============================================================

import { BaseRepository } from './BaseRepository';
import { logger } from '@/utils/logger';
import type { MarkingSession, MarkingSessionState, SessionEvent } from '@/types/workspace';
import * as Crypto from 'expo-crypto';

const log = logger.create('MarkingSessionRepository');

interface SessionRow {
  id: string;
  package_id: string;
  student_id: string;
  exam_id: string;
  examiner_id: string;
  marker_name: string;
  started_at: number;
  last_active_at: number;
  completed_at: number | null;
  state: MarkingSessionState;
  duration_seconds: number;
  revision_count: number;
  current_question: number;
  notes: string | null;
  is_locked: number;
}

interface SessionEventRow {
  id: string;
  session_id: string;
  event_type: string;
  from_state: string | null;
  to_state: string | null;
  payload_json: string | null;
  created_at: number;
}

function mapRowToSession(row: SessionRow): MarkingSession {
  return {
    id: row.id,
    packageId: row.package_id,
    studentId: row.student_id,
    examId: row.exam_id,
    examinerId: row.examiner_id,
    markerName: row.marker_name,
    startedAt: row.started_at,
    lastActiveAt: row.last_active_at,
    completedAt: row.completed_at ?? undefined,
    state: row.state,
    durationSeconds: row.duration_seconds,
    revisionCount: row.revision_count,
    currentQuestion: row.current_question,
    notes: row.notes ?? undefined,
    isLocked: row.is_locked === 1,
  };
}

export class MarkingSessionRepository extends BaseRepository {
  async save(session: MarkingSession): Promise<void> {
    await this.execute(
      `INSERT OR REPLACE INTO marking_sessions (
        id, package_id, student_id, exam_id, examiner_id, marker_name,
        started_at, last_active_at, completed_at, state,
        duration_seconds, revision_count, current_question, notes, is_locked
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        session.id,
        session.packageId,
        session.studentId,
        session.examId,
        session.examinerId,
        session.markerName,
        session.startedAt,
        session.lastActiveAt,
        session.completedAt ?? null,
        session.state,
        session.durationSeconds,
        session.revisionCount,
        session.currentQuestion,
        session.notes ?? null,
        session.isLocked ? 1 : 0,
      ]
    );
    log.debug('Marking session saved', { id: session.id, state: session.state });
  }

  async getById(id: string): Promise<MarkingSession | null> {
    const row = await this.queryFirst<SessionRow>(
      'SELECT * FROM marking_sessions WHERE id = ?', [id]
    );
    return row ? mapRowToSession(row) : null;
  }

  async getByStudentId(studentId: string): Promise<MarkingSession | null> {
    const row = await this.queryFirst<SessionRow>(
      'SELECT * FROM marking_sessions WHERE student_id = ? ORDER BY started_at DESC LIMIT 1',
      [studentId]
    );
    return row ? mapRowToSession(row) : null;
  }

  async getByPackageId(packageId: string): Promise<MarkingSession[]> {
    const rows = await this.queryAll<SessionRow>(
      'SELECT * FROM marking_sessions WHERE package_id = ? ORDER BY last_active_at DESC',
      [packageId]
    );
    return rows.map(mapRowToSession);
  }

  async updateState(id: string, state: MarkingSessionState, extra?: Partial<MarkingSession>): Promise<void> {
    const now = Date.now();
    await this.execute(
      `UPDATE marking_sessions
       SET state = ?, last_active_at = ?,
           duration_seconds = COALESCE(?, duration_seconds),
           completed_at = COALESCE(?, completed_at),
           is_locked = COALESCE(?, is_locked),
           notes = COALESCE(?, notes),
           current_question = COALESCE(?, current_question)
       WHERE id = ?`,
      [
        state,
        now,
        extra?.durationSeconds ?? null,
        extra?.completedAt ?? null,
        extra?.isLocked != null ? (extra.isLocked ? 1 : 0) : null,
        extra?.notes ?? null,
        extra?.currentQuestion ?? null,
        id,
      ]
    );
    log.info('Session state updated', { id, state });
  }

  async logEvent(event: Omit<SessionEvent, 'id'>): Promise<void> {
    const id = await Crypto.randomUUID();
    await this.execute(
      `INSERT INTO session_events (id, session_id, event_type, from_state, to_state, payload_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        event.sessionId,
        event.eventType,
        event.fromState ?? null,
        event.toState ?? null,
        event.payload ? JSON.stringify(event.payload) : null,
        event.createdAt,
      ]
    );
  }

  async getEventsForSession(sessionId: string): Promise<SessionEvent[]> {
    const rows = await this.queryAll<SessionEventRow>(
      'SELECT * FROM session_events WHERE session_id = ? ORDER BY created_at ASC',
      [sessionId]
    );
    return rows.map((r) => ({
      id: r.id,
      sessionId: r.session_id,
      eventType: r.event_type,
      fromState: (r.from_state as MarkingSessionState) ?? undefined,
      toState: (r.to_state as MarkingSessionState) ?? undefined,
      payload: r.payload_json ? JSON.parse(r.payload_json) : undefined,
      createdAt: r.created_at,
    }));
  }
}

export const markingSessionRepository = new MarkingSessionRepository();
