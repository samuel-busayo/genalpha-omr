// ============================================================
// ActivityRepository — SQLite persistence for examiner timeline activity
// ============================================================

import { BaseRepository } from './BaseRepository';
import { logger } from '@/utils/logger';
import type { ActivityRecord } from '@/types/workspace';

const log = logger.create('ActivityRepository');

interface ActivityRow {
  id: string;
  event_type: string;
  title: string;
  description: string;
  metadata_json: string | null;
  created_at: number;
}

function mapRowToRecord(row: ActivityRow): ActivityRecord {
  return {
    id: row.id,
    eventType: row.event_type,
    title: row.title,
    description: row.description,
    metadata: row.metadata_json ? JSON.parse(row.metadata_json) : undefined,
    createdAt: row.created_at,
  };
}

export class ActivityRepository extends BaseRepository {
  async addActivity(activity: ActivityRecord): Promise<void> {
    await this.execute(
      `INSERT INTO recent_activities (id, event_type, title, description, metadata_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        activity.id,
        activity.eventType,
        activity.title,
        activity.description,
        activity.metadata ? JSON.stringify(activity.metadata) : null,
        activity.createdAt,
      ]
    );
    log.debug('Activity logged', { type: activity.eventType, title: activity.title });
  }

  async getRecent(limit = 20): Promise<ActivityRecord[]> {
    const rows = await this.queryAll<ActivityRow>(
      'SELECT * FROM recent_activities ORDER BY created_at DESC LIMIT ?',
      [limit]
    );
    return rows.map(mapRowToRecord);
  }

  async clear(): Promise<void> {
    await this.execute('DELETE FROM recent_activities');
    log.info('Activity history cleared');
  }
}

export const activityRepository = new ActivityRepository();
