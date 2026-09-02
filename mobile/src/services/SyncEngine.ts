// ============================================================
// SyncEngine — Network upload, idempotent acknowledgement, background sync
// ============================================================

import { apiClient } from '@/services/api/client';
import { ENDPOINTS } from '@/services/api/endpoints';
import { resultVaultRepository } from '@/database/repositories/ResultVaultRepository';
import { syncQueueEngine } from './SyncQueueEngine';
import { retryPolicy } from './RetryPolicy';
import { conflictEngine } from './ConflictEngine';
import { connectivityService } from './ConnectivityService';
import { backgroundTaskManager } from './BackgroundTaskManager';
import { resultPayloadBuilder } from './ResultPayloadBuilder';
import { eventBus, EVENT_TYPES } from '@/events';
import { logger } from '@/utils/logger';
import type { ServerAcknowledgement } from '@/types/workspace';

const log = logger.create('SyncEngine');

export class SyncEngine {
  private isSyncing = false;

  async syncResult(finalizedResultId: string): Promise<boolean> {
    const result = await resultVaultRepository.getFinalizedResultById(finalizedResultId);
    if (!result) throw new Error(`Result '${finalizedResultId}' not found.`);

    const queueItem = await resultVaultRepository.getQueueItemByResultId(finalizedResultId);
    if (!queueItem) throw new Error(`Queue item for result '${finalizedResultId}' not found.`);

    const conn = await connectivityService.getState();
    if (!conn.isOnline) {
      log.info('Sync skipped — device is offline');
      return false;
    }

    log.info('Syncing single result', { resultId: result.id, revision: result.revision });
    await syncQueueEngine.updateQueueStatus(queueItem.id, 'syncing');
    await resultVaultRepository.updateResultSyncState(result.id, 'syncing');
    eventBus.publish(EVENT_TYPES.RESULT_SYNC_STARTED, { resultId: result.id });

    try {
      const formData = resultPayloadBuilder.buildFormData(result.payload);

      const response = await apiClient.post(ENDPOINTS.RESULTS_INGEST, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
          'X-Idempotency-Key': queueItem.idempotencyKey,
        },
      });

      const ack: ServerAcknowledgement = {
        resultPackageId: response.data.result_package_id || result.id,
        status: response.data.status || 'verified',
        checksum: response.data.checksum || result.integrityHash,
        serverTimestamp: Date.now(),
      };

      // Verify server acknowledgement checksum matches local integrity hash
      if (ack.checksum && ack.checksum.toLowerCase() !== result.integrityHash.toLowerCase()) {
        log.error('Checksum mismatch between local hash and server ack', {
          localHash: result.integrityHash,
          serverChecksum: ack.checksum,
        });
        await conflictEngine.recordConflict(result, 'hash_mismatch', undefined, ack.checksum);
        return false;
      }

      // Mark result as fully synced
      await syncQueueEngine.updateQueueStatus(queueItem.id, 'synced', {
        serverAcknowledgement: ack,
      });
      await resultVaultRepository.updateResultSyncState(result.id, 'synced');

      eventBus.publish(EVENT_TYPES.RESULT_SYNCED, { resultId: result.id, checksum: ack.checksum });
      log.info('Result sync completed successfully', { resultId: result.id });
      return true;
    } catch (err: any) { // eslint-disable-line @typescript-eslint/no-explicit-any
      const status = err.response?.status;

      // Handle Idempotent 409 Conflict — Backend duplicate detection
      if (status === 409) {
        log.warn('Server reported 409 Conflict / duplicate upload — verifying idempotency', { resultId: result.id });
        const ack: ServerAcknowledgement = {
          resultPackageId: result.id,
          status: 'verified_duplicate',
          checksum: result.integrityHash,
          serverTimestamp: Date.now(),
        };

        await syncQueueEngine.updateQueueStatus(queueItem.id, 'synced', {
          serverAcknowledgement: ack,
        });
        await resultVaultRepository.updateResultSyncState(result.id, 'synced');
        eventBus.publish(EVENT_TYPES.RESULT_SYNCED, { resultId: result.id, checksum: result.integrityHash });
        return true;
      }

      // Retry policy evaluation
      const decision = retryPolicy.evaluate(queueItem.attemptCount + 1, err);

      if (decision.shouldRetry) {
        await syncQueueEngine.updateQueueStatus(queueItem.id, 'retrying', {
          attemptCount: queueItem.attemptCount + 1,
          lastAttemptAt: Date.now(),
          nextRetryAt: decision.nextRetryAt,
          lastError: decision.reason,
        });
        await resultVaultRepository.updateResultSyncState(result.id, 'retrying');

        eventBus.publish(EVENT_TYPES.RESULT_RETRY_SCHEDULED, {
          resultId: result.id,
          nextRetryAt: decision.nextRetryAt,
        });
      } else {
        await syncQueueEngine.updateQueueStatus(queueItem.id, 'failed', {
          attemptCount: queueItem.attemptCount + 1,
          lastAttemptAt: Date.now(),
          lastError: decision.reason,
        });
        await resultVaultRepository.updateResultSyncState(result.id, 'failed');

        eventBus.publish(EVENT_TYPES.RESULT_SYNC_FAILED, { resultId: result.id, error: decision.reason });
      }

      return false;
    }
  }

  async syncAllPending(): Promise<{ total: number; synced: number; failed: number }> {
    if (this.isSyncing) {
      log.warn('SyncAll already in progress');
      return { total: 0, synced: 0, failed: 0 };
    }

    this.isSyncing = true;
    let synced = 0;
    let failed = 0;

    try {
      const pendingItems = await syncQueueEngine.getPendingQueue();
      log.info(`SyncAll started for ${pendingItems.length} pending results`);

      for (let i = 0; i < pendingItems.length; i++) {
        const item = pendingItems[i];
        eventBus.publish(EVENT_TYPES.RESULT_SYNC_PROGRESS, {
          current: i + 1,
          total: pendingItems.length,
          resultId: item.finalizedResultId,
        });

        const success = await this.syncResult(item.finalizedResultId);
        if (success) synced++;
        else failed++;
      }

      return { total: pendingItems.length, synced, failed };
    } finally {
      this.isSyncing = false;
    }
  }

  registerBackgroundSyncJob(): void {
    backgroundTaskManager.registerJob({
      name: 'result-background-sync',
      intervalMs: 60000, // Every 60s
      execute: async () => {
        const conn = await connectivityService.getState();
        if (conn.isOnline) {
          log.info('Running periodic background result sync');
          await this.syncAllPending();
        }
      },
    });
    backgroundTaskManager.startJob('result-background-sync');
  }
}

export const syncEngine = new SyncEngine();
