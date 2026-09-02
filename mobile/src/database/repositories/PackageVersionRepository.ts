// ============================================================
// PackageVersionRepository — SQLite persistence for multi-version package records
// ============================================================

import { BaseRepository } from './BaseRepository';
import { logger } from '@/utils/logger';
import { PackageVersionEntity } from '@/domain/package/models/entities/PackageVersionEntity';

const log = logger.create('PackageVersionRepository');

interface PackageVersionRow {
  id: string;
  package_id: string;
  version_number: number;
  semver: string;
  download_date: number;
  manifest_json: string;
  is_active: number;
  size_bytes: number;
}

function mapRowToEntity(row: PackageVersionRow): PackageVersionEntity {
  return new PackageVersionEntity({
    id: row.id,
    packageId: row.package_id,
    versionNumber: row.version_number,
    semver: row.semver,
    downloadDate: row.download_date,
    manifestJson: row.manifest_json,
    isActive: row.is_active === 1,
    sizeBytes: row.size_bytes,
  });
}

export class PackageVersionRepository extends BaseRepository {
  async getVersionsForPackage(packageId: string): Promise<PackageVersionEntity[]> {
    const rows = await this.queryAll<PackageVersionRow>(
      'SELECT * FROM package_versions WHERE package_id = ? ORDER BY version_number DESC',
      [packageId]
    );
    return rows.map(mapRowToEntity);
  }

  async save(version: PackageVersionEntity): Promise<void> {
    await this.execute(
      `INSERT OR REPLACE INTO package_versions (
        id, package_id, version_number, semver, download_date, manifest_json, is_active, size_bytes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        version.id,
        version.packageId,
        version.versionNumber,
        version.semver.toString(),
        version.downloadDate,
        version.manifestJson,
        version.isActive ? 1 : 0,
        version.sizeBytes,
      ]
    );
    log.info('Package version saved', { id: version.id, version: version.versionNumber });
  }

  async setActiveVersion(packageId: string, versionId: string): Promise<void> {
    await this.transaction(async () => {
      await this.execute('UPDATE package_versions SET is_active = 0 WHERE package_id = ?', [packageId]);
      await this.execute('UPDATE package_versions SET is_active = 1 WHERE id = ?', [versionId]);
    });
    log.info('Switched active package version', { packageId, versionId });
  }
}

export const packageVersionRepository = new PackageVersionRepository();
