// ============================================================
// StudentFlagRepository — SQLite persistence for student flags
// ============================================================

import { BaseRepository } from './BaseRepository';
import { logger } from '@/utils/logger';
import type { StudentFlagRecord, StudentFlag } from '@/types/workspace';
import * as Crypto from 'expo-crypto';

const log = logger.create('StudentFlagRepository');

interface FlagRow {
  id: string;
  student_id: string;
  package_id: string;
  flag: StudentFlag;
  notes: string | null;
  created_at: number;
}

function mapRow(row: FlagRow): StudentFlagRecord {
  return {
    id: row.id,
    studentId: row.student_id,
    packageId: row.package_id,
    flag: row.flag,
    notes: row.notes ?? undefined,
    createdAt: row.created_at,
  };
}

export class StudentFlagRepository extends BaseRepository {
  async addFlag(studentId: string, packageId: string, flag: StudentFlag, notes?: string): Promise<StudentFlagRecord> {
    const id = await Crypto.randomUUID();
    const rec: StudentFlagRecord = { id, studentId, packageId, flag, notes, createdAt: Date.now() };
    await this.execute(
      'INSERT INTO student_flags (id, student_id, package_id, flag, notes, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [id, studentId, packageId, flag, notes ?? null, rec.createdAt]
    );
    log.info('Student flag added', { studentId, flag });
    return rec;
  }

  async getFlagsForStudent(studentId: string): Promise<StudentFlagRecord[]> {
    const rows = await this.queryAll<FlagRow>(
      'SELECT * FROM student_flags WHERE student_id = ? ORDER BY created_at DESC',
      [studentId]
    );
    return rows.map(mapRow);
  }

  async getFlagsForPackage(packageId: string): Promise<StudentFlagRecord[]> {
    const rows = await this.queryAll<FlagRow>(
      'SELECT * FROM student_flags WHERE package_id = ? ORDER BY created_at DESC',
      [packageId]
    );
    return rows.map(mapRow);
  }

  async removeFlag(id: string): Promise<void> {
    await this.execute('DELETE FROM student_flags WHERE id = ?', [id]);
    log.info('Student flag removed', { id });
  }

  async hasFlag(studentId: string, flag: StudentFlag): Promise<boolean> {
    const row = await this.queryFirst<{ id: string }>(
      'SELECT id FROM student_flags WHERE student_id = ? AND flag = ? LIMIT 1',
      [studentId, flag]
    );
    return !!row;
  }
}

export const studentFlagRepository = new StudentFlagRepository();
