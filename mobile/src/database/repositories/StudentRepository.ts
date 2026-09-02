// ============================================================
// StudentRepository — SQLite persistence for student records inside packages
// ============================================================

import { BaseRepository } from './BaseRepository';
import { logger } from '@/utils/logger';
import type { StudentRecord, StudentStatus } from '@/types/workspace';

const log = logger.create('StudentRepository');

interface StudentRow {
  id: string;
  package_id: string;
  name: string;
  roll_number: string;
  omr_id: string;
  admission_number: string;
  status: StudentStatus;
  score: number | null;
  total_score: number | null;
  photo_url: string | null;
  completion_timestamp: number | null;
}

function mapRowToRecord(row: StudentRow): StudentRecord {
  return {
    id: row.id,
    packageId: row.package_id,
    name: row.name,
    rollNumber: row.roll_number,
    omrId: row.omr_id,
    admissionNumber: row.admission_number,
    status: row.status,
    score: row.score ?? undefined,
    totalScore: row.total_score ?? undefined,
    photoUrl: row.photo_url ?? undefined,
    completionTimestamp: row.completion_timestamp ?? undefined,
  };
}

export class StudentRepository extends BaseRepository {
  async getByPackageId(packageId: string): Promise<StudentRecord[]> {
    const rows = await this.queryAll<StudentRow>(
      'SELECT * FROM students WHERE package_id = ? ORDER BY roll_number ASC',
      [packageId]
    );
    return rows.map(mapRowToRecord);
  }

  async getById(id: string): Promise<StudentRecord | null> {
    const row = await this.queryFirst<StudentRow>('SELECT * FROM students WHERE id = ?', [id]);
    return row ? mapRowToRecord(row) : null;
  }

  async save(student: StudentRecord): Promise<void> {
    await this.execute(
      `INSERT OR REPLACE INTO students (
        id, package_id, name, roll_number, omr_id, admission_number,
        status, score, total_score, photo_url, completion_timestamp
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        student.id,
        student.packageId,
        student.name,
        student.rollNumber,
        student.omrId,
        student.admissionNumber,
        student.status,
        student.score ?? null,
        student.totalScore ?? null,
        student.photoUrl ?? null,
        student.completionTimestamp ?? null,
      ]
    );
    log.info('Student saved', { studentId: student.id });
  }

  async saveBatch(students: StudentRecord[]): Promise<void> {
    await this.transaction(async () => {
      for (const student of students) {
        await this.save(student);
      }
    });
    log.info('Saved batch of students', { count: students.length });
  }

  async updateStatus(id: string, status: StudentStatus, score?: number, totalScore?: number): Promise<void> {
    const now = Date.now();
    await this.execute(
      `UPDATE students SET status = ?, score = ?, total_score = ?, completion_timestamp = ? WHERE id = ?`,
      [status, score ?? null, totalScore ?? null, now, id]
    );
    log.info('Updated student status', { id, status });
  }

  async countByPackage(packageId: string): Promise<{ total: number; completed: number; pending: number }> {
    const rows = await this.queryAll<{ status: StudentStatus; count: number }>(
      'SELECT status, COUNT(*) as count FROM students WHERE package_id = ? GROUP BY status',
      [packageId]
    );
    let total = 0;
    let completed = 0;
    let pending = 0;
    for (const r of rows) {
      total += r.count;
      if (r.status === 'completed' || r.status === 'synced') {
        completed += r.count;
      } else {
        pending += r.count;
      }
    }
    return { total, completed, pending };
  }
}

export const studentRepository = new StudentRepository();
