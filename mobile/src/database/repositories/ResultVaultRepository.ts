// ============================================================
// ResultVaultRepository — SQLite persistence for finalized results, revisions, queue, & conflicts
// ============================================================

import { BaseRepository } from './BaseRepository';
import { logger } from '@/utils/logger';
import type {
  FinalizedResult,
  ResultRevision,
  ResultSyncQueueItem,
  ResultConflictRecord,
  SyncStatus,
  ConflictType,
  ConflictResolutionState,
} from '@/types/workspace';

const log = logger.create('ResultVaultRepository');

interface FinalizedResultRow {
  id: string;
  result_id: string;
  package_id: string;
  package_version: number;
  exam_id: string;
  student_id: string;
  student_omr_id: string;
  student_name: string;
  admission_number: string;
  school_tenant_id: string | null;
  subject: string;
  class_name: string;
  examiner_id: string;
  marker_name: string;
  device_id: string;
  marking_session_id: string | null;
  scan_attempt_id: string | null;
  vision_provider: string;
  recognition_timestamp: number;
  review_timestamp: number;
  finalized_at: number;
  question_count: number;
  option_mode: string;
  score: number;
  percentage: number;
  correct_count: number;
  wrong_count: number;
  unanswered_count: number;
  void_count: number;
  revision: number;
  integrity_hash: string;
  sync_state: SyncStatus;
  payload_json: string;
}

interface ResultRevisionRow {
  id: string;
  finalized_result_id: string;
  revision: number;
  previous_hash: string | null;
  new_hash: string;
  changed_by: string;
  reason: string;
  changes_json: string;
  created_at: number;
}

interface ResultSyncQueueRow {
  id: string;
  finalized_result_id: string;
  idempotency_key: string;
  revision: number;
  priority: number;
  status: 'queued' | 'syncing' | 'synced' | 'retrying' | 'conflict' | 'failed';
  attempt_count: number;
  last_attempt_at: number | null;
  next_retry_at: number | null;
  last_error: string | null;
  server_acknowledgement_json: string | null;
  created_at: number;
  updated_at: number;
}

interface ResultConflictRow {
  id: string;
  finalized_result_id: string;
  local_revision: number;
  server_revision: number | null;
  local_hash: string;
  server_hash: string | null;
  conflict_type: ConflictType;
  details_json: string | null;
  resolution_state: ConflictResolutionState;
  created_at: number;
  resolved_at: number | null;
}

function mapRowToFinalizedResult(row: FinalizedResultRow): FinalizedResult {
  return {
    id: row.id,
    resultId: row.result_id,
    packageId: row.package_id,
    packageVersion: row.package_version,
    examId: row.exam_id,
    studentId: row.student_id,
    studentOmrId: row.student_omr_id,
    studentName: row.student_name,
    admissionNumber: row.admission_number,
    schoolTenantId: row.school_tenant_id ?? undefined,
    subject: row.subject,
    className: row.class_name,
    examinerId: row.examiner_id,
    markerName: row.marker_name,
    deviceId: row.device_id,
    markingSessionId: row.marking_session_id ?? undefined,
    scanAttemptId: row.scan_attempt_id ?? undefined,
    visionProvider: row.vision_provider,
    recognitionTimestamp: row.recognition_timestamp,
    reviewTimestamp: row.review_timestamp,
    finalizedAt: row.finalized_at,
    questionCount: row.question_count,
    optionMode: row.option_mode,
    score: row.score,
    percentage: row.percentage,
    correctCount: row.correct_count,
    wrongCount: row.wrong_count,
    unansweredCount: row.unanswered_count,
    voidCount: row.void_count,
    revision: row.revision,
    integrityHash: row.integrity_hash,
    syncState: row.sync_state,
    payload: JSON.parse(row.payload_json),
  };
}

function mapRowToRevision(row: ResultRevisionRow): ResultRevision {
  return {
    id: row.id,
    finalizedResultId: row.finalized_result_id,
    revision: row.revision,
    previousHash: row.previous_hash ?? undefined,
    newHash: row.new_hash,
    changedBy: row.changed_by,
    reason: row.reason,
    changes: JSON.parse(row.changes_json),
    createdAt: row.created_at,
  };
}

function mapRowToQueueItem(row: ResultSyncQueueRow): ResultSyncQueueItem {
  return {
    id: row.id,
    finalizedResultId: row.finalized_result_id,
    idempotencyKey: row.idempotency_key,
    revision: row.revision,
    priority: row.priority,
    status: row.status,
    attemptCount: row.attempt_count,
    lastAttemptAt: row.last_attempt_at ?? undefined,
    nextRetryAt: row.next_retry_at ?? undefined,
    lastError: row.last_error ?? undefined,
    serverAcknowledgement: row.server_acknowledgement_json ? JSON.parse(row.server_acknowledgement_json) : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapRowToConflict(row: ResultConflictRow): ResultConflictRecord {
  return {
    id: row.id,
    finalizedResultId: row.finalized_result_id,
    localRevision: row.local_revision,
    serverRevision: row.server_revision ?? undefined,
    localHash: row.local_hash,
    serverHash: row.server_hash ?? undefined,
    conflictType: row.conflict_type,
    details: row.details_json ? JSON.parse(row.details_json) : undefined,
    resolutionState: row.resolution_state,
    createdAt: row.created_at,
    resolvedAt: row.resolved_at ?? undefined,
  };
}

export class ResultVaultRepository extends BaseRepository {
  // ── Finalized Results ───────────────────────────────────────────────────────

  async saveFinalizedResult(result: FinalizedResult): Promise<void> {
    await this.execute(
      `INSERT OR REPLACE INTO finalized_results (
        id, result_id, package_id, package_version, exam_id, student_id,
        student_omr_id, student_name, admission_number, school_tenant_id,
        subject, class_name, examiner_id, marker_name, device_id,
        marking_session_id, scan_attempt_id, vision_provider,
        recognition_timestamp, review_timestamp, finalized_at,
        question_count, option_mode, score, percentage, correct_count,
        wrong_count, unanswered_count, void_count, revision, integrity_hash,
        sync_state, payload_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        result.id,
        result.resultId,
        result.packageId,
        result.packageVersion,
        result.examId,
        result.studentId,
        result.studentOmrId,
        result.studentName,
        result.admissionNumber,
        result.schoolTenantId ?? null,
        result.subject,
        result.className,
        result.examinerId,
        result.markerName,
        result.deviceId,
        result.markingSessionId ?? null,
        result.scanAttemptId ?? null,
        result.visionProvider,
        result.recognitionTimestamp,
        result.reviewTimestamp,
        result.finalizedAt,
        result.questionCount,
        result.optionMode,
        result.score,
        result.percentage,
        result.correctCount,
        result.wrongCount,
        result.unansweredCount,
        result.voidCount,
        result.revision,
        result.integrityHash,
        result.syncState,
        JSON.stringify(result.payload),
      ]
    );
    log.info('Finalized result saved in vault', { id: result.id, studentId: result.studentId, syncState: result.syncState });
  }

  async getFinalizedResultById(id: string): Promise<FinalizedResult | null> {
    const row = await this.queryFirst<FinalizedResultRow>(
      'SELECT * FROM finalized_results WHERE id = ?',
      [id]
    );
    return row ? mapRowToFinalizedResult(row) : null;
  }

  async getFinalizedResultByStudent(studentId: string): Promise<FinalizedResult | null> {
    const row = await this.queryFirst<FinalizedResultRow>(
      'SELECT * FROM finalized_results WHERE student_id = ? ORDER BY revision DESC LIMIT 1',
      [studentId]
    );
    return row ? mapRowToFinalizedResult(row) : null;
  }

  async getAllFinalizedResults(): Promise<FinalizedResult[]> {
    const rows = await this.queryAll<FinalizedResultRow>(
      'SELECT * FROM finalized_results ORDER BY finalized_at DESC'
    );
    return rows.map(mapRowToFinalizedResult);
  }

  async getFinalizedResultsBySyncState(syncState: SyncStatus): Promise<FinalizedResult[]> {
    const rows = await this.queryAll<FinalizedResultRow>(
      'SELECT * FROM finalized_results WHERE sync_state = ? ORDER BY finalized_at DESC',
      [syncState]
    );
    return rows.map(mapRowToFinalizedResult);
  }

  async updateResultSyncState(id: string, syncState: SyncStatus): Promise<void> {
    await this.execute('UPDATE finalized_results SET sync_state = ? WHERE id = ?', [syncState, id]);
    log.info('Result sync state updated', { id, syncState });
  }

  // ── Revisions ───────────────────────────────────────────────────────────────

  async saveRevision(revision: ResultRevision): Promise<void> {
    await this.execute(
      `INSERT INTO result_revisions (
        id, finalized_result_id, revision, previous_hash, new_hash,
        changed_by, reason, changes_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        revision.id,
        revision.finalizedResultId,
        revision.revision,
        revision.previousHash ?? null,
        revision.newHash,
        revision.changedBy,
        revision.reason,
        JSON.stringify(revision.changes),
        revision.createdAt,
      ]
    );
    log.info('Result revision saved', { resultId: revision.finalizedResultId, revision: revision.revision });
  }

  async getRevisionsForResult(finalizedResultId: string): Promise<ResultRevision[]> {
    const rows = await this.queryAll<ResultRevisionRow>(
      'SELECT * FROM result_revisions WHERE finalized_result_id = ? ORDER BY revision ASC',
      [finalizedResultId]
    );
    return rows.map(mapRowToRevision);
  }

  // ── Sync Queue ──────────────────────────────────────────────────────────────

  async saveQueueItem(item: ResultSyncQueueItem): Promise<void> {
    await this.execute(
      `INSERT OR REPLACE INTO result_sync_queue (
        id, finalized_result_id, idempotency_key, revision, priority,
        status, attempt_count, last_attempt_at, next_retry_at, last_error,
        server_acknowledgement_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        item.id,
        item.finalizedResultId,
        item.idempotencyKey,
        item.revision,
        item.priority,
        item.status,
        item.attemptCount,
        item.lastAttemptAt ?? null,
        item.nextRetryAt ?? null,
        item.lastError ?? null,
        item.serverAcknowledgement ? JSON.stringify(item.serverAcknowledgement) : null,
        item.createdAt,
        item.updatedAt,
      ]
    );
    log.debug('Queue item saved', { id: item.id, status: item.status });
  }

  async getQueueItemByResultId(finalizedResultId: string): Promise<ResultSyncQueueItem | null> {
    const row = await this.queryFirst<ResultSyncQueueRow>(
      'SELECT * FROM result_sync_queue WHERE finalized_result_id = ?',
      [finalizedResultId]
    );
    return row ? mapRowToQueueItem(row) : null;
  }

  async getPendingQueueItems(): Promise<ResultSyncQueueItem[]> {
    const now = Date.now();
    const rows = await this.queryAll<ResultSyncQueueRow>(
      `SELECT * FROM result_sync_queue
       WHERE status IN ('queued', 'retrying')
         AND (next_retry_at IS NULL OR next_retry_at <= ?)
       ORDER BY priority DESC, created_at ASC`,
      [now]
    );
    return rows.map(mapRowToQueueItem);
  }

  async getAllQueueItems(): Promise<ResultSyncQueueItem[]> {
    const rows = await this.queryAll<ResultSyncQueueRow>(
      'SELECT * FROM result_sync_queue ORDER BY created_at DESC'
    );
    return rows.map(mapRowToQueueItem);
  }

  async deleteQueueItem(id: string): Promise<void> {
    await this.execute('DELETE FROM result_sync_queue WHERE id = ?', [id]);
  }

  // ── Conflicts ───────────────────────────────────────────────────────────────

  async saveConflict(conflict: ResultConflictRecord): Promise<void> {
    await this.execute(
      `INSERT OR REPLACE INTO result_conflicts (
        id, finalized_result_id, local_revision, server_revision, local_hash,
        server_hash, conflict_type, details_json, resolution_state, created_at, resolved_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        conflict.id,
        conflict.finalizedResultId,
        conflict.localRevision,
        conflict.serverRevision ?? null,
        conflict.localHash,
        conflict.serverHash ?? null,
        conflict.conflictType,
        conflict.details ? JSON.stringify(conflict.details) : null,
        conflict.resolutionState,
        conflict.createdAt,
        conflict.resolvedAt ?? null,
      ]
    );
    log.warn('Result conflict record saved', { id: conflict.id, type: conflict.conflictType });
  }

  async getAllConflicts(): Promise<ResultConflictRecord[]> {
    const rows = await this.queryAll<ResultConflictRow>(
      'SELECT * FROM result_conflicts ORDER BY created_at DESC'
    );
    return rows.map(mapRowToConflict);
  }

  async getUnresolvedConflicts(): Promise<ResultConflictRecord[]> {
    const rows = await this.queryAll<ResultConflictRow>(
      "SELECT * FROM result_conflicts WHERE resolution_state = 'unresolved' ORDER BY created_at DESC"
    );
    return rows.map(mapRowToConflict);
  }
}

export const resultVaultRepository = new ResultVaultRepository();
