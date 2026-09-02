// ============================================================
// PackageRepository — SQLite persistence for examination packages
// ============================================================

import { BaseRepository } from './BaseRepository';
import { logger } from '@/utils/logger';
import type { PackageRecord, PackageStatus } from '@/types/workspace';

const log = logger.create('PackageRepository');

interface PackageRow {
  id: string;
  title: string;
  subject: string;
  class_name: string;
  session: string;
  term: string;
  teacher_name: string;
  question_count: number;
  option_mode: string;
  download_date: number;
  size_bytes: number;
  completion_percent: number;
  is_favorite: number;
  is_recent: number;
  last_opened_at: number | null;
  status: PackageStatus;
}

function mapRowToRecord(row: PackageRow): PackageRecord {
  return {
    id: row.id,
    title: row.title,
    subject: row.subject,
    className: row.class_name,
    session: row.session,
    term: row.term,
    teacherName: row.teacher_name,
    questionCount: row.question_count,
    optionMode: row.option_mode,
    downloadDate: row.download_date,
    sizeBytes: row.size_bytes,
    completionPercent: row.completion_percent,
    isFavorite: row.is_favorite === 1,
    isRecent: row.is_recent === 1,
    lastOpenedAt: row.last_opened_at ?? undefined,
    status: row.status,
  };
}

export class PackageRepository extends BaseRepository {
  async getAll(): Promise<PackageRecord[]> {
    const rows = await this.queryAll<PackageRow>('SELECT * FROM packages ORDER BY download_date DESC');
    return rows.map(mapRowToRecord);
  }

  async getById(id: string): Promise<PackageRecord | null> {
    const row = await this.queryFirst<PackageRow>('SELECT * FROM packages WHERE id = ?', [id]);
    return row ? mapRowToRecord(row) : null;
  }

  async save(pkg: PackageRecord): Promise<void> {
    await this.execute(
      `INSERT OR REPLACE INTO packages (
        id, title, subject, class_name, session, term, teacher_name,
        question_count, option_mode, download_date, size_bytes,
        completion_percent, is_favorite, is_recent, last_opened_at, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        pkg.id,
        pkg.title,
        pkg.subject,
        pkg.className,
        pkg.session,
        pkg.term,
        pkg.teacherName,
        pkg.questionCount,
        pkg.optionMode,
        pkg.downloadDate,
        pkg.sizeBytes,
        pkg.completionPercent,
        pkg.isFavorite ? 1 : 0,
        pkg.isRecent ? 1 : 0,
        pkg.lastOpenedAt ?? null,
        pkg.status,
      ]
    );
    log.info('Package saved', { packageId: pkg.id });
  }

  async toggleFavorite(id: string, isFavorite: boolean): Promise<void> {
    await this.execute('UPDATE packages SET is_favorite = ? WHERE id = ?', [isFavorite ? 1 : 0, id]);
    log.info('Toggled favorite package', { id, isFavorite });
  }

  async updateLastOpened(id: string): Promise<void> {
    const now = Date.now();
    await this.execute('UPDATE packages SET last_opened_at = ?, is_recent = 1 WHERE id = ?', [now, id]);
    log.info('Updated package last opened timestamp', { id, now });
  }

  async updateCompletion(id: string, percent: number, status: PackageStatus): Promise<void> {
    await this.execute('UPDATE packages SET completion_percent = ?, status = ? WHERE id = ?', [percent, status, id]);
  }

  async deleteById(id: string): Promise<void> {
    await this.execute('DELETE FROM packages WHERE id = ?', [id]);
    log.info('Package deleted', { id });
  }

  async count(): Promise<number> {
    const res = await this.queryFirst<{ count: number }>('SELECT COUNT(*) as count FROM packages');
    return res?.count ?? 0;
  }
}

export const packageRepository = new PackageRepository();
