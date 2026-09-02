// ============================================================
// HealthWorkflow — Orchestrates package health audits and health dashboard metrics
// ============================================================

import { packageHealthService } from '@/services/PackageHealthService';
import { packageHealthRepository } from '@/database/repositories/PackageHealthRepository';
import { PackageHealthEntity } from '@/domain/package/models/entities/PackageHealthEntity';
import { usePackageHealthStore } from '@/store/packageHealthStore';

export class HealthWorkflow {
  async evaluateHealth(packageId: string): Promise<PackageHealthEntity> {
    const health = await packageHealthService.checkHealth(packageId);
    usePackageHealthStore.getState().setHealthRecord(health);
    return health;
  }

  async getAllPackageHealth(): Promise<PackageHealthEntity[]> {
    return packageHealthRepository.getAllHealth();
  }
}

export const healthWorkflow = new HealthWorkflow();
