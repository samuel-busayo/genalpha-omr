// ============================================================
// PackageHealthRepository — SQLite persistence for package health score & status
// ============================================================

import { BaseRepository } from './BaseRepository';
import { logger } from '@/utils/logger';
import { PackageHealthEntity, HealthStatus } from '@/domain/package/models/entities/PackageHealthEntity';

const log = logger.create('PackageHealthRepository');

interface PackageHealthRow {
  package_id: string;
  health_status: HealthStatus;
  health_score: number;
  issues_json: string | null;
  checked_at: number;
}

function mapRowToEntity(row: PackageHealthRow): PackageHealthEntity {
  return new PackageHealthEntity({
    packageId: row.package_id,
    healthStatus: row.health_status,
    healthScore: row.health_score,
    issues: row.issues_json ? JSON.parse(row.issues_json) : [],
    checkedAt: row.checked_at,
  });
}

export class PackageHealthRepository extends BaseRepository {
  async getHealth(packageId: string): Promise<PackageHealthEntity | null> {
    const row = await this.queryFirst<PackageHealthRow>('SELECT * FROM package_health WHERE package_id = ?', [packageId]);
    return row ? mapRowToEntity(row) : null;
  }

  async getAllHealth(): Promise<PackageHealthEntity[]> {
    const rows = await this.queryAll<PackageHealthRow>('SELECT * FROM package_health ORDER BY health_score ASC');
    return rows.map(mapRowToEntity);
  }

  async save(entity: PackageHealthEntity): Promise<void> {
    await this.execute(
      `INSERT OR REPLACE INTO package_health (
        package_id, health_status, health_score, issues_json, checked_at
      ) VALUES (?, ?, ?, ?, ?)`,
      [
        entity.packageId,
        entity.healthStatus,
        entity.healthScore,
        JSON.stringify(entity.issues),
        entity.checkedAt,
      ]
    );
    log.info('Saved package health status', { packageId: entity.packageId, status: entity.healthStatus });
  }
}

export const packageHealthRepository = new PackageHealthRepository();
