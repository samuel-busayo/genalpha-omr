// ============================================================
// QueueStatisticsRepository — Cached aggregate queue stats per package
// ============================================================

import { BaseRepository } from './BaseRepository';
import { logger } from '@/utils/logger';
import type { QueueStatistics } from '@/types/workspace';

const log = logger.create('QueueStatisticsRepository');

interface StatsRow {
  package_id: string;
  total_students: number;
  completed: number;
  in_progress: number;
  paused: number;
  absent: number;
  replacement: number;
  requires_review: number;
  not_started: number;
  average_time_seconds: number;
  completion_percent: number;
  updated_at: number;
}

function mapRow(row: StatsRow): QueueStatistics {
  return {
    packageId: row.package_id,
    totalStudents: row.total_students,
    completed: row.completed,
    inProgress: row.in_progress,
    paused: row.paused,
    absent: row.absent,
    replacement: row.replacement,
    requiresReview: row.requires_review,
    notStarted: row.not_started,
    averageTimeSeconds: row.average_time_seconds,
    completionPercent: row.completion_percent,
    updatedAt: row.updated_at,
  };
}

export class QueueStatisticsRepository extends BaseRepository {
  async save(stats: QueueStatistics): Promise<void> {
    await this.execute(
      `INSERT OR REPLACE INTO queue_statistics (
        package_id, total_students, completed, in_progress, paused,
        absent, replacement, requires_review, not_started,
        average_time_seconds, completion_percent, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        stats.packageId,
        stats.totalStudents,
        stats.completed,
        stats.inProgress,
        stats.paused,
        stats.absent,
        stats.replacement,
        stats.requiresReview,
        stats.notStarted,
        stats.averageTimeSeconds,
        stats.completionPercent,
        stats.updatedAt,
      ]
    );
    log.debug('Queue statistics saved', { packageId: stats.packageId });
  }

  async getByPackageId(packageId: string): Promise<QueueStatistics | null> {
    const row = await this.queryFirst<StatsRow>(
      'SELECT * FROM queue_statistics WHERE package_id = ?',
      [packageId]
    );
    return row ? mapRow(row) : null;
  }
}

export const queueStatisticsRepository = new QueueStatisticsRepository();
