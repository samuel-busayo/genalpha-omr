// ============================================================
// ResultSyncWorkflow — Orchestrates single & bulk sync queue operations
// ============================================================

import { syncResultCommand } from '@/commands/SyncResultCommand';
import { syncAllResultsCommand } from '@/commands/SyncAllResultsCommand';
import { retryResultSyncCommand } from '@/commands/RetryResultSyncCommand';
import { resultVaultRepository } from '@/database/repositories/ResultVaultRepository';
import { useSyncStore } from '@/store/syncStore';
import { logger } from '@/utils/logger';

const log = logger.create('ResultSyncWorkflow');

export class ResultSyncWorkflow {
  async refreshQueueState(): Promise<void> {
    const items = await resultVaultRepository.getAllQueueItems();
    useSyncStore.getState().setQueueItems(items);

    const counts = {
      total: items.length,
      pending: items.filter((i) => i.status === 'queued').length,
      syncing: items.filter((i) => i.status === 'syncing').length,
      synced: items.filter((i) => i.status === 'synced').length,
      failed: items.filter((i) => i.status === 'failed').length,
      conflict: items.filter((i) => i.status === 'conflict').length,
    };
    useSyncStore.getState().setCounts(counts);
  }

  async syncResult(finalizedResultId: string): Promise<boolean> {
    const success = await syncResultCommand.execute(finalizedResultId);
    await this.refreshQueueState();
    return success;
  }

  async syncAll(): Promise<void> {
    useSyncStore.getState().setSyncing(true);
    try {
      log.info('Running syncAll workflow');
      await syncAllResultsCommand.execute();
      await this.refreshQueueState();
    } finally {
      useSyncStore.getState().setSyncing(false);
    }
  }

  async retryFailed(finalizedResultId: string): Promise<boolean> {
    const success = await retryResultSyncCommand.execute(finalizedResultId);
    await this.refreshQueueState();
    return success;
  }
}

export const resultSyncWorkflow = new ResultSyncWorkflow();
