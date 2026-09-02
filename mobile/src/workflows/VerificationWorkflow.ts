// ============================================================
// VerificationWorkflow — Orchestrates cryptographic verification reports
// ============================================================

import { packageValidator, RawPackagePayload, ValidationReport } from '@/domain/package/validators/PackageValidator';
import { verificationLogRepository, VerificationLogRecord } from '@/database/repositories/VerificationLogRepository';

export class VerificationWorkflow {
  async verifyPackagePayload(payload: RawPackagePayload): Promise<ValidationReport> {
    return packageValidator.validatePackage(payload);
  }

  async getAuditLogs(packageId: string): Promise<VerificationLogRecord[]> {
    return verificationLogRepository.getLogsForPackage(packageId);
  }
}

export const verificationWorkflow = new VerificationWorkflow();
