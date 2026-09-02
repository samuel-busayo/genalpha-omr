// ============================================================
// ResumeStateRepository — Single-row resume pointer for examiner workspace
// ============================================================

import { BaseRepository } from './BaseRepository';
import { logger } from '@/utils/logger';
import type { ResumeStateRecord } from '@/types/workspace';

const log = logger.create('ResumeStateRepository');

interface ResumeRow {
  id: string;
  last_package_id: string | null;
  last_student_id: string | null;
  last_session_id: string | null;
  last_screen_path: string | null;
  last_question: number;
  updated_at: number;
}

function mapRow(row: ResumeRow): ResumeStateRecord {
  return {
    id: 'singleton',
    lastPackageId: row.last_package_id ?? undefined,
    lastStudentId: row.last_student_id ?? undefined,
    lastSessionId: row.last_session_id ?? undefined,
    lastScreenPath: row.last_screen_path ?? undefined,
    lastQuestion: row.last_question,
    updatedAt: row.updated_at,
  };
}

export class ResumeStateRepository extends BaseRepository {
  async save(state: Partial<Omit<ResumeStateRecord, 'id'>>): Promise<void> {
    const now = Date.now();
    await this.execute(
      `INSERT OR REPLACE INTO resume_state (
        id, last_package_id, last_student_id, last_session_id,
        last_screen_path, last_question, updated_at
      ) VALUES ('singleton', ?, ?, ?, ?, ?, ?)`,
      [
        state.lastPackageId ?? null,
        state.lastStudentId ?? null,
        state.lastSessionId ?? null,
        state.lastScreenPath ?? null,
        state.lastQuestion ?? 1,
        now,
      ]
    );
    log.debug('Resume state saved');
  }

  async load(): Promise<ResumeStateRecord | null> {
    const row = await this.queryFirst<ResumeRow>(
      "SELECT * FROM resume_state WHERE id = 'singleton'"
    );
    return row ? mapRow(row) : null;
  }

  async clear(): Promise<void> {
    await this.execute("DELETE FROM resume_state WHERE id = 'singleton'");
    log.info('Resume state cleared');
  }
}

export const resumeStateRepository = new ResumeStateRepository();
