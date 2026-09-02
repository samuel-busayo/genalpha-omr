// ============================================================
// ImportPackageCommand — Command to import payload into SQLite
// ============================================================

import type { Command } from './Command';
import { packageImporter } from '@/services/PackageImporter';
import { RawPackagePayload } from '@/domain/package/validators/PackageValidator';

export interface ImportPackagePayload {
  packageId: string;
  payload: RawPackagePayload;
}

export class ImportPackageCommand implements Command<boolean, ImportPackagePayload> {
  async execute({ packageId, payload }: ImportPackagePayload): Promise<boolean> {
    return packageImporter.importPackagePayload(packageId, payload);
  }
}

export const importPackageCommand = new ImportPackageCommand();
