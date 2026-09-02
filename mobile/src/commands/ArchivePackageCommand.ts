// ============================================================
// ArchivePackageCommand — Command to archive an examination package
// ============================================================

import type { Command } from './Command';
import { packageRepository } from '@/database/repositories/PackageRepository';
import { eventBus, EVENT_TYPES } from '@/events';

export class ArchivePackageCommand implements Command<void, string> {
  async execute(packageId: string): Promise<void> {
    await packageRepository.updateCompletion(packageId, 100, 'synced');
    eventBus.publish(EVENT_TYPES.PACKAGE_ARCHIVED, { packageId });
  }
}

export const archivePackageCommand = new ArchivePackageCommand();
