// ============================================================
// ScanCheckpointRepository — SQLite persistence for scanner checkpoints
// ============================================================

import { BaseRepository } from './BaseRepository';
import { logger } from '@/utils/logger';
import type { ScanCheckpoint, CheckpointName } from '@/types/workspace';
import * as Crypto from 'expo-crypto';

const log = logger.create('ScanCheckpointRepository');

interface CheckpointRow {
  id: string;
  scan_session_id: string;
  name: CheckpointName;
  reached_at: number;
  metadata_json: string | null;
}

function mapRowToCheckpoint(row: CheckpointRow): ScanCheckpoint {
  return {
    id: row.id,
    scanSessionId: row.scan_session_id,
    name: row.name,
    reachedAt: row.reached_at,
    metadata: row.metadata_json ? JSON.parse(row.metadata_json) : undefined,
  };
}

export class ScanCheckpointRepository extends BaseRepository {
  async recordCheckpoint(
    sessionId: string,
    name: CheckpointName,
    metadata?: Record<string, unknown>
  ): Promise<ScanCheckpoint> {
    const id = await Crypto.randomUUID();
    const reachedAt = Date.now();
    const checkpoint: ScanCheckpoint = {
      id,
      scanSessionId: sessionId,
      name,
      reachedAt,
      metadata,
    };

    await this.execute(
      `INSERT INTO scan_checkpoints (id, scan_session_id, name, reached_at, metadata_json)
       VALUES (?, ?, ?, ?, ?)`,
      [id, sessionId, name, reachedAt, metadata ? JSON.stringify(metadata) : null]
    );

    log.debug('Scan checkpoint recorded', { sessionId, name });
    return checkpoint;
  }

  async getCheckpointsForSession(sessionId: string): Promise<ScanCheckpoint[]> {
    const rows = await this.queryAll<CheckpointRow>(
      'SELECT * FROM scan_checkpoints WHERE scan_session_id = ? ORDER BY reached_at ASC',
      [sessionId]
    );
    return rows.map(mapRowToCheckpoint);
  }
}

export const scanCheckpointRepository = new ScanCheckpointRepository();
