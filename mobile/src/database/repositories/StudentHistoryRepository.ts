// ============================================================
// StudentHistoryRepository — Append-only per-student event history
// ============================================================

import { BaseRepository } from './BaseRepository';
import { logger } from '@/utils/logger';
import type { StudentHistoryRecord } from '@/types/workspace';
import * as Crypto from 'expo-crypto';

const log = logger.create('StudentHistoryRepository');

interface HistoryRow {
  id: string;
  student_id: string;
  package_id: string;
  session_id: string | null;
  event_type: string;
  description: string;
  metadata_json: string | null;
  created_at: number;
}

function mapRow(row: HistoryRow): StudentHistoryRecord {
  return {
    id: row.id,
    studentId: row.student_id,
    packageId: row.package_id,
    sessionId: row.session_id ?? undefined,
    eventType: row.event_type,
    description: row.description,
    metadata: row.metadata_json ? JSON.parse(row.metadata_json) : undefined,
    createdAt: row.created_at,
  };
}

export class StudentHistoryRepository extends BaseRepository {
  async append(entry: Omit<StudentHistoryRecord, 'id'>): Promise<void> {
    const id = await Crypto.randomUUID();
    await this.execute(
      `INSERT INTO student_history (id, student_id, package_id, session_id, event_type, description, metadata_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        entry.studentId,
        entry.packageId,
        entry.sessionId ?? null,
        entry.eventType,
        entry.description,
        entry.metadata ? JSON.stringify(entry.metadata) : null,
        entry.createdAt,
      ]
    );
    log.debug('Student history entry appended', { studentId: entry.studentId, event: entry.eventType });
  }

  async getHistoryForStudent(studentId: string, limit = 50): Promise<StudentHistoryRecord[]> {
    const rows = await this.queryAll<HistoryRow>(
      'SELECT * FROM student_history WHERE student_id = ? ORDER BY created_at DESC LIMIT ?',
      [studentId, limit]
    );
    return rows.map(mapRow);
  }
}

export const studentHistoryRepository = new StudentHistoryRepository();
