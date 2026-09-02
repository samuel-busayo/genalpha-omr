// ============================================================
// SyncQueueEngine — Queue management & idempotency key generation
// ============================================================

import { resultVaultRepository } from '@/database/repositories/ResultVaultRepository';
import { eventBus, EVENT_TYPES } from '@/events';
import { logger } from '@/utils/logger';
import type { FinalizedResult, ResultSyncQueueItem } from '@/types/workspace';
import * as Crypto from 'expo-crypto';

const log = logger.create('SyncQueueEngine');

export class SyncQueueEngine {
  /**
   * Deterministic idempotency key: tenant + exam + student + revision + device
   */
  generateIdempotencyKey(result: FinalizedResult): string {
    const tenant = result.schoolTenantId || 'default-tenant';
    const raw = `${tenant}:${result.examId}:${result.studentId}:r${result.revision}:${result.deviceId}`;
    return raw;
  }

  async enqueueResult(result: FinalizedResult, priority = 1): Promise<ResultSyncQueueItem> {
    const existingQueueItem = await resultVaultRepository.getQueueItemByResultId(result.id);

    const idempotencyKey = this.generateIdempotencyKey(result);
    const now = Date.now();

    const queueItem: ResultSyncQueueItem = {
      id: existingQueueItem?.id || (await Crypto.randomUUID()),
      finalizedResultId: result.id,
      idempotencyKey,
      revision: result.revision,
      priority,
      status: 'queued',
      attemptCount: existingQueueItem?.attemptCount || 0,
      createdAt: existingQueueItem?.createdAt || now,
      updatedAt: now,
    };

    await resultVaultRepository.saveQueueItem(queueItem);
    await resultVaultRepository.updateResultSyncState(result.id, 'queued');

    eventBus.publish(EVENT_TYPES.RESULT_QUEUED, { resultId: result.id, queueId: queueItem.id });
    log.info('Result queued for sync', { resultId: result.id, idempotencyKey });

    return queueItem;
  }

  async updateQueueStatus(
    queueId: string,
    status: ResultSyncQueueItem['status'],
    extra?: Partial<ResultSyncQueueItem>
  ): Promise<void> {
    const items = await resultVaultRepository.getAllQueueItems();
    const item = items.find((i) => i.id === queueId);
    if (!item) return;

    const updated: ResultSyncQueueItem = {
      ...item,
      status,
      ...extra,
      updatedAt: Date.now(),
    };

    await resultVaultRepository.saveQueueItem(updated);
    log.debug('Queue item status updated', { queueId, status });
  }

  async getPendingQueue(): Promise<ResultSyncQueueItem[]> {
    return resultVaultRepository.getPendingQueueItems();
  }
}

export const syncQueueEngine = new SyncQueueEngine();
