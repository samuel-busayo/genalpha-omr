// ============================================================
// ImportWorkflow — Orchestrates package payload parsing and SQLite insertion
// ============================================================

import { packageImporter } from '@/services/PackageImporter';
import { RawPackagePayload } from '@/domain/package/validators/PackageValidator';

export class ImportWorkflow {
  async importPackage(packageId: string, payload: RawPackagePayload): Promise<boolean> {
    return packageImporter.importPackagePayload(packageId, payload);
  }
}

export const importWorkflow = new ImportWorkflow();
