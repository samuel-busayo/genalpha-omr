// ============================================================
// NotesRepository — SQLite persistence for examiner notes
// ============================================================

import { BaseRepository } from './BaseRepository';
import { logger } from '@/utils/logger';
import type { ExaminerNote, NoteType } from '@/types/workspace';

const log = logger.create('NotesRepository');

interface NoteRow {
  id: string;
  student_id: string;
  package_id: string;
  note_type: NoteType;
  content: string;
  created_at: number;
  updated_at: number;
}

function mapRowToRecord(row: NoteRow): ExaminerNote {
  return {
    id: row.id,
    studentId: row.student_id,
    packageId: row.package_id,
    noteType: row.note_type,
    content: row.content,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class NotesRepository extends BaseRepository {
  async getByStudentId(studentId: string): Promise<ExaminerNote[]> {
    const rows = await this.queryAll<NoteRow>(
      'SELECT * FROM examiner_notes WHERE student_id = ? ORDER BY created_at DESC',
      [studentId]
    );
    return rows.map(mapRowToRecord);
  }

  async getByPackageId(packageId: string): Promise<ExaminerNote[]> {
    const rows = await this.queryAll<NoteRow>(
      'SELECT * FROM examiner_notes WHERE package_id = ? ORDER BY created_at DESC',
      [packageId]
    );
    return rows.map(mapRowToRecord);
  }

  async save(note: ExaminerNote): Promise<void> {
    await this.execute(
      `INSERT OR REPLACE INTO examiner_notes (
        id, student_id, package_id, note_type, content, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        note.id,
        note.studentId,
        note.packageId,
        note.noteType,
        note.content,
        note.createdAt,
        note.updatedAt,
      ]
    );
    log.info('Examiner note saved', { noteId: note.id, studentId: note.studentId });
  }

  async deleteById(id: string): Promise<void> {
    await this.execute('DELETE FROM examiner_notes WHERE id = ?', [id]);
    log.info('Examiner note deleted', { id });
  }
}

export const notesRepository = new NotesRepository();
