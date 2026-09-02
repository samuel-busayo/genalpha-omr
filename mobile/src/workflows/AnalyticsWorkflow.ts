// ============================================================
// AnalyticsWorkflow — Queue analytics aggregation and reporting
// ============================================================

import { queueManager } from '@/services/QueueManager';
import { useAnalyticsStore } from '@/store/analyticsStore';
import { queueStatisticsRepository } from '@/database/repositories/QueueStatisticsRepository';
import { logger } from '@/utils/logger';
import type { QueueStatistics } from '@/types/workspace';

const log = logger.create('AnalyticsWorkflow');

export class AnalyticsWorkflow {
  async getStatsForPackage(packageId: string): Promise<QueueStatistics> {
    // Check if cached in-memory first
    const cached = useAnalyticsStore.getState().statsByPackage[packageId];
    if (cached && Date.now() - cached.updatedAt < 60_000) {
      return cached;
    }

    // Try persisted cache
    const persisted = await queueStatisticsRepository.getByPackageId(packageId);
    if (persisted && Date.now() - persisted.updatedAt < 300_000) {
      useAnalyticsStore.getState().setStats(packageId, persisted);
      return persisted;
    }

    // Recompute from live data
    log.info('Recomputing queue statistics', { packageId });
    const students = await queueManager.loadQueue(packageId);
    const stats = await queueManager.computeStatistics(packageId, students);
    useAnalyticsStore.getState().setStats(packageId, stats);
    return stats;
  }

  async refreshStats(packageId: string): Promise<QueueStatistics> {
    const students = await queueManager.loadQueue(packageId);
    const stats = await queueManager.computeStatistics(packageId, students);
    useAnalyticsStore.getState().setStats(packageId, stats);
    log.info('Stats refreshed', { packageId, completion: stats.completionPercent });
    return stats;
  }
}

export const analyticsWorkflow = new AnalyticsWorkflow();
