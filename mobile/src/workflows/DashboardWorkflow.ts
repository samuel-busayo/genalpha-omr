// ============================================================
// DashboardWorkflow — Orchestrates Dashboard loading, widgets, and intelligence prioritization
// ============================================================

import { packageService } from '@/services/PackageService';
import { studentRepository } from '@/database/repositories/StudentRepository';
import { storageService } from '@/services/StorageService';
import { productivityService } from '@/services/ProductivityService';
import { activityRepository } from '@/database/repositories/ActivityRepository';
import { usePackageStore } from '@/store/packageStore';
import { useWorkspaceStore } from '@/store/workspaceStore';
import { logger } from '@/utils/logger';
import type { PackageRecord, StudentRecord } from '@/types/workspace';

const log = logger.create('DashboardWorkflow');

export class DashboardWorkflow {
  async loadDashboardData(): Promise<void> {
    log.info('Loading Dashboard workflow state...');

    // 1. Fetch all packages
    const packages = await packageService.loadAllPackages();
    usePackageStore.getState().setPackages(packages);

    // 2. Intelligence: Determine highest priority unfinished exam for "Continue Working"
    let highestPriorityResume: { packageRecord: PackageRecord; lastStudent: StudentRecord; completionPercent: number } | null = null;

    const inProgressPackages = packages.filter((p) => p.status === 'in_progress' || p.completionPercent < 100);
    if (inProgressPackages.length > 0) {
      // Sort by last opened timestamp or completion percent
      const targetPackage = inProgressPackages.sort((a, b) => (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0))[0];
      const students = await studentRepository.getByPackageId(targetPackage.id);
      const pendingStudent = students.find((s) => s.status === 'in_progress' || s.status === 'not_started') || students[0];

      if (pendingStudent) {
        highestPriorityResume = {
          packageRecord: targetPackage,
          lastStudent: pendingStudent,
          completionPercent: targetPackage.completionPercent,
        };
      }
    }

    useWorkspaceStore.getState().setResumeState(highestPriorityResume);

    // 3. Load Storage Breakdown
    await storageService.getStorageBreakdown();

    // 4. Load Productivity Metrics
    await productivityService.loadProductivityMetrics();

    // 5. Load Recent Timeline Activities
    const activities = await activityRepository.getRecent(20);
    useWorkspaceStore.getState().setRecentActivities(activities);

    log.info('Dashboard workflow data loaded successfully');
  }
}

export const dashboardWorkflow = new DashboardWorkflow();
