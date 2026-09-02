// ============================================================
// DownloadRepository — SQLite persistence for download queue and items
// ============================================================

import { BaseRepository } from './BaseRepository';
import { logger } from '@/utils/logger';
import { DownloadItemEntity, DownloadStatus } from '@/domain/package/models/entities/DownloadItemEntity';

const log = logger.create('DownloadRepository');

interface DownloadRow {
  id: string;
  package_id: string;
  package_title: string;
  url: string;
  status: DownloadStatus;
  bytes_downloaded: number;
  total_bytes: number;
  speed_bps: number;
  eta_seconds: number;
  priority: number;
  created_at: number;
  updated_at: number;
}

function mapRowToEntity(row: DownloadRow): DownloadItemEntity {
  return new DownloadItemEntity({
    id: row.id,
    packageId: row.package_id,
    packageTitle: row.package_title,
    url: row.url,
    status: row.status,
    bytesDownloaded: row.bytes_downloaded,
    totalBytes: row.total_bytes,
    speedBps: row.speed_bps,
    etaSeconds: row.eta_seconds,
    priority: row.priority,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
}

export class DownloadRepository extends BaseRepository {
  async getAll(): Promise<DownloadItemEntity[]> {
    const rows = await this.queryAll<DownloadRow>('SELECT * FROM download_queue ORDER BY priority DESC, created_at ASC');
    return rows.map(mapRowToEntity);
  }

  async getById(id: string): Promise<DownloadItemEntity | null> {
    const row = await this.queryFirst<DownloadRow>('SELECT * FROM download_queue WHERE id = ?', [id]);
    return row ? mapRowToEntity(row) : null;
  }

  async save(item: DownloadItemEntity): Promise<void> {
    await this.execute(
      `INSERT OR REPLACE INTO download_queue (
        id, package_id, package_title, url, status, bytes_downloaded,
        total_bytes, speed_bps, eta_seconds, priority, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        item.id,
        item.packageId,
        item.packageTitle,
        item.url,
        item.status,
        item.bytesDownloaded,
        item.totalBytes,
        item.speedBps,
        item.etaSeconds,
        item.priority,
        item.createdAt,
        item.updatedAt,
      ]
    );
    log.debug('Download item saved', { id: item.id, status: item.status });
  }

  async deleteById(id: string): Promise<void> {
    await this.execute('DELETE FROM download_queue WHERE id = ?', [id]);
    log.info('Download queue item deleted', { id });
  }
}

export const downloadRepository = new DownloadRepository();
