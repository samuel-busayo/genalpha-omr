// ============================================================
// VerifyPackageCommand — Command to re-verify package integrity
// ============================================================

import type { Command } from './Command';
import { packageHealthService } from '@/services/PackageHealthService';
import { eventBus, EVENT_TYPES } from '@/events';

export class VerifyPackageCommand implements Command<void, string> {
  async execute(packageId: string): Promise<void> {
    const health = await packageHealthService.checkHealth(packageId);
    eventBus.publish(EVENT_TYPES.PACKAGE_VERIFIED, { packageId, healthScore: health.healthScore });
  }
}

export const verifyPackageCommand = new VerifyPackageCommand();
