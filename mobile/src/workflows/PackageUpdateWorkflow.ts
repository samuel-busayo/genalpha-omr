// ============================================================
// PackageUpdateWorkflow — Orchestrates package version upgrades and version switching
// ============================================================

import { packageVersionRepository } from '@/database/repositories/PackageVersionRepository';
import { PackageVersionEntity } from '@/domain/package/models/entities/PackageVersionEntity';

export class PackageUpdateWorkflow {
  async getVersions(packageId: string): Promise<PackageVersionEntity[]> {
    return packageVersionRepository.getVersionsForPackage(packageId);
  }

  async switchActiveVersion(packageId: string, versionId: string): Promise<void> {
    await packageVersionRepository.setActiveVersion(packageId, versionId);
  }
}

export const packageUpdateWorkflow = new PackageUpdateWorkflow();
