// ============================================================
// OpenPackageCommand — Opens an examination package and updates store + history
// ============================================================

import type { Command } from './Command';
import { router } from 'expo-router';
import { eventBus, EVENT_TYPES } from '@/events';
import { packageRepository } from '@/database/repositories/PackageRepository';
import { productivityRepository } from '@/database/repositories/ProductivityRepository';
import { activityRepository } from '@/database/repositories/ActivityRepository';
import { usePackageStore } from '@/store/packageStore';
import * as Crypto from 'expo-crypto';

export class OpenPackageCommand implements Command<void, string> {
  async execute(packageId: string): Promise<void> {
    const pkg = await packageRepository.getById(packageId);
    if (pkg) {
      await packageRepository.updateLastOpened(packageId);
      await productivityRepository.incrementOpenedPackages();
      usePackageStore.getState().setActivePackage(pkg);

      const activity = {
        id: await Crypto.randomUUID(),
        eventType: EVENT_TYPES.PACKAGE_OPENED,
        title: `Opened ${pkg.title}`,
        description: `Exam package for ${pkg.className} - ${pkg.subject}`,
        createdAt: Date.now(),
      };
      await activityRepository.addActivity(activity);
      eventBus.publish(EVENT_TYPES.PACKAGE_OPENED, { packageId, title: pkg.title });
    }

    router.push(`/packages/${packageId}` as any);
  }
}

export const openPackageCommand = new OpenPackageCommand();
