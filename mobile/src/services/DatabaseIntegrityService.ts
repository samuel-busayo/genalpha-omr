// ============================================================
// DatabaseIntegrityService — Database health, corruption detection & diagnostics
// ============================================================

import { getDatabase } from '@/database/client';
import { logger } from '@/utils/logger';

const log = logger.create('DatabaseIntegrityService');

export interface DatabaseDiagnosticsReport {
  isHealthy: boolean;
  quickCheckResult: string;
  tableCounts: {
    packages: number;
    students: number;
    markingSessions: number;
    visionResults: number;
    scoreRecords: number;
    finalizedResults: number;
    syncQueue: number;
    conflicts: number;
  };
  appliedMigrationsCount: number;
  checkedAt: number;
}

export class DatabaseIntegrityService {
  async runIntegrityCheck(): Promise<DatabaseDiagnosticsReport> {
    log.info('Running database integrity check...');
    const db = getDatabase();

    let quickCheckResult = 'unknown';
    let isHealthy = false;

    try {
      const checkRow = (await db.getFirstAsync('PRAGMA quick_check')) as { quick_check?: string } | null;
      quickCheckResult = checkRow?.quick_check || 'ok';
      isHealthy = quickCheckResult.toLowerCase() === 'ok';
    } catch (err) {
      log.error('PRAGMA quick_check failed', err);
      quickCheckResult = 'error';
    }

    const counts = {
      packages: await this.getTableCount(db, 'packages'),
      students: await this.getTableCount(db, 'students'),
      markingSessions: await this.getTableCount(db, 'marking_sessions'),
      visionResults: await this.getTableCount(db, 'vision_results'),
      scoreRecords: await this.getTableCount(db, 'score_records'),
      finalizedResults: await this.getTableCount(db, 'finalized_results'),
      syncQueue: await this.getTableCount(db, 'result_sync_queue'),
      conflicts: await this.getTableCount(db, 'result_conflicts'),
    };

    const appliedMigrations = await this.getTableCount(db, '_migrations');

    const report: DatabaseDiagnosticsReport = {
      isHealthy,
      quickCheckResult,
      tableCounts: counts,
      appliedMigrationsCount: appliedMigrations,
      checkedAt: Date.now(),
    };

    log.info('Database integrity check finished', { isHealthy, quickCheckResult });
    return report;
  }

  private async getTableCount(db: any, tableName: string): Promise<number> { // eslint-disable-line @typescript-eslint/no-explicit-any
    try {
      const row = (await db.getFirstAsync(`SELECT COUNT(*) as count FROM ${tableName}`)) as { count: number } | null;
      return row?.count || 0;
    } catch {
      return 0;
    }
  }
}

export const databaseIntegrityService = new DatabaseIntegrityService();
