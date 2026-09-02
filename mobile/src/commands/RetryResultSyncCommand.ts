// ============================================================
// RetryResultSyncCommand — Reset failed/retrying item back to queue
// ============================================================

import type { Command } from './Command';
import { resultVaultRepository } from '@/database/repositories/ResultVaultRepository';
import { syncQueueEngine } from '@/services/SyncQueueEngine';
import { syncEngine } from '@/services/SyncEngine';

export class RetryResultSyncCommand implements Command<boolean, string> {
  async execute(finalizedResultId: string): Promise<boolean> {
    const queueItem = await resultVaultRepository.getQueueItemByResultId(finalizedResultId);
    if (queueItem) {
      await syncQueueEngine.updateQueueStatus(queueItem.id, 'queued', {
        nextRetryAt: undefined,
        lastError: undefined,
      });
    }
    return syncEngine.syncResult(finalizedResultId);
  }
}

export const retryResultSyncCommand = new RetryResultSyncCommand();
