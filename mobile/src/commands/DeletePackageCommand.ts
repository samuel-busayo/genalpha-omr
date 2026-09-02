// ============================================================
// DeletePackageCommand — Removes an examination package from local SQLite storage
// ============================================================

import type { Command } from './Command';
import { packageRepository } from '@/database/repositories/PackageRepository';
import { usePackageStore } from '@/store/packageStore';
import { activityRepository } from '@/database/repositories/ActivityRepository';
import * as Crypto from 'expo-crypto';

export class DeletePackageCommand implements Command<void, string> {
  async execute(packageId: string): Promise<void> {
    const pkg = await packageRepository.getById(packageId);
    await packageRepository.deleteById(packageId);
    usePackageStore.getState().removePackageLocally(packageId);

    if (pkg) {
      await activityRepository.addActivity({
        id: await Crypto.randomUUID(),
        eventType: 'package:deleted',
        title: `Deleted ${pkg.title}`,
        description: `Removed package for ${pkg.className}`,
        createdAt: Date.now(),
      });
    }
  }
}

export const deletePackageCommand = new DeletePackageCommand();
