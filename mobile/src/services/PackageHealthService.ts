// ============================================================
// PackageHealthService — Package health inspection and status calculation
// ============================================================

import { packageHealthRepository } from '@/database/repositories/PackageHealthRepository';
import { verificationLogRepository } from '@/database/repositories/VerificationLogRepository';
import { packageRepository } from '@/database/repositories/PackageRepository';
import { PackageHealthEntity, HealthStatus } from '@/domain/package/models/entities/PackageHealthEntity';
import { eventBus, EVENT_TYPES } from '@/events';
import { logger } from '@/utils/logger';

const log = logger.create('PackageHealthService');

export class PackageHealthService {
  async checkHealth(packageId: string): Promise<PackageHealthEntity> {
    log.info('Evaluating health for package', { packageId });

    const pkg = await packageRepository.getById(packageId);
    const logs = await verificationLogRepository.getLogsForPackage(packageId);

    const issues: string[] = [];
    let score = 100;
    let status: HealthStatus = 'healthy';

    if (!pkg) {
      status = 'critical';
      score = 0;
      issues.push('Package record missing in SQLite repository');
    } else {
      const failedLog = logs.find((l) => l.result === 'failed');
      if (failedLog) {
        status = 'needs_attention';
        score -= 40;
        issues.push(`Last verification failed: ${failedLog.errorMessage || 'Checksum mismatch'}`);
      }

      if (pkg.completionPercent < 100 && pkg.status === 'in_progress') {
        score -= 10;
      }
    }

    if (score >= 90) status = 'healthy';
    else if (score >= 70) status = 'warning';
    else if (score >= 50) status = 'needs_attention';
    else status = 'critical';

    const health = new PackageHealthEntity({
      packageId,
      healthStatus: status,
      healthScore: score,
      issues,
      checkedAt: Date.now(),
    });

    await packageHealthRepository.save(health);
    eventBus.publish(EVENT_TYPES.HEALTH_UPDATED, { packageId, status, score });

    return health;
  }
}

export const packageHealthService = new PackageHealthService();
