// ============================================================
// QueueWorkflow — Orchestrates queue operations: load, sort, filter, search, stats
// ============================================================

import { queueManager } from '@/services/QueueManager';
import { useQueueStore } from '@/store/queueStore';
import { useAnalyticsStore } from '@/store/analyticsStore';
import { eventBus, EVENT_TYPES } from '@/events';
import { logger } from '@/utils/logger';
import type { QueueFilterOption, QueueSortOption } from '@/types/workspace';

const log = logger.create('QueueWorkflow');

export class QueueWorkflow {
  async loadQueue(packageId: string): Promise<void> {
    const store = useQueueStore.getState();
    store.setLoading(true);
    store.setPackageId(packageId);

    try {
      const students = await queueManager.loadQueue(packageId);
      const sorted = queueManager.sort(students, store.activeSort);
      const filtered = queueManager.filter(sorted, store.activeFilter);
      const searched = queueManager.search(filtered, store.searchQuery);

      store.setStudents(students);
      store.setFiltered(searched);

      // Compute and cache stats
      const stats = await queueManager.computeStatistics(packageId, students);
      useAnalyticsStore.getState().setStats(packageId, stats);

      eventBus.publish(EVENT_TYPES.STUDENT_QUEUE_OPENED, { packageId, count: students.length });
      log.info('Queue loaded', { packageId, count: students.length });
    } finally {
      store.setLoading(false);
    }
  }

  applyFilter(filter: QueueFilterOption): void {
    const store = useQueueStore.getState();
    store.setFilter(filter);
    const filtered = queueManager.filter(store.allStudents, filter);
    const searched = queueManager.search(filtered, store.searchQuery);
    store.setFiltered(searched);
  }

  applySort(sort: QueueSortOption): void {
    const store = useQueueStore.getState();
    store.setSort(sort);
    const sorted = queueManager.sort(store.allStudents, sort);
    const filtered = queueManager.filter(sorted, store.activeFilter);
    const searched = queueManager.search(filtered, store.searchQuery);
    store.setFiltered(searched);
  }

  applySearch(query: string): void {
    const store = useQueueStore.getState();
    store.setSearchQuery(query);
    const sorted = queueManager.sort(store.allStudents, store.activeSort);
    const filtered = queueManager.filter(sorted, store.activeFilter);
    const searched = queueManager.search(filtered, query);
    store.setFiltered(searched);
  }
}

export const queueWorkflow = new QueueWorkflow();
