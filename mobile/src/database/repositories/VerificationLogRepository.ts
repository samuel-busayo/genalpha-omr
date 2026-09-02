// ============================================================
// VerificationLogRepository — SQLite persistence for package integrity verification audit logs
// ============================================================

import { BaseRepository } from './BaseRepository';
import { logger } from '@/utils/logger';

const log = logger.create('VerificationLogRepository');

export interface VerificationLogRecord {
  id: string;
  packageId: string;
  versionId?: string;
  result: 'passed' | 'failed';
  sha256Match: boolean;
  signatureValid: boolean;
  manifestValid: boolean;
  errorMessage?: string;
  createdAt: number;
}

interface VerificationLogRow {
  id: string;
  package_id: string;
  version_id: string | null;
  result: 'passed' | 'failed';
  sha256_match: number;
  signature_valid: number;
  manifest_valid: number;
  error_message: string | null;
  created_at: number;
}

function mapRowToRecord(row: VerificationLogRow): VerificationLogRecord {
  return {
    id: row.id,
    packageId: row.package_id,
    versionId: row.version_id ?? undefined,
    result: row.result,
    sha256Match: row.sha256_match === 1,
    signatureValid: row.signature_valid === 1,
    manifestValid: row.manifest_valid === 1,
    errorMessage: row.error_message ?? undefined,
    createdAt: row.created_at,
  };
}

export class VerificationLogRepository extends BaseRepository {
  async save(rec: VerificationLogRecord): Promise<void> {
    await this.execute(
      `INSERT INTO verification_logs (
        id, package_id, version_id, result, sha256_match, signature_valid, manifest_valid, error_message, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        rec.id,
        rec.packageId,
        rec.versionId ?? null,
        rec.result,
        rec.sha256Match ? 1 : 0,
        rec.signatureValid ? 1 : 0,
        rec.manifestValid ? 1 : 0,
        rec.errorMessage ?? null,
        rec.createdAt,
      ]
    );
    log.info('Verification log created', { packageId: rec.packageId, result: rec.result });
  }

  async getLogsForPackage(packageId: string): Promise<VerificationLogRecord[]> {
    const rows = await this.queryAll<VerificationLogRow>(
      'SELECT * FROM verification_logs WHERE package_id = ? ORDER BY created_at DESC',
      [packageId]
    );
    return rows.map(mapRowToRecord);
  }
}

export const verificationLogRepository = new VerificationLogRepository();
