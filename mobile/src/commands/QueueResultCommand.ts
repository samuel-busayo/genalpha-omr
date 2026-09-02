// ============================================================
// QueueResultCommand — Enqueue finalized result for sync
// ============================================================

import type { Command } from './Command';
import { syncQueueEngine } from '@/services/SyncQueueEngine';
import { resultVaultRepository } from '@/database/repositories/ResultVaultRepository';
import type { ResultSyncQueueItem } from '@/types/workspace';

export class QueueResultCommand implements Command<ResultSyncQueueItem, string> {
  async execute(finalizedResultId: string): Promise<ResultSyncQueueItem> {
    const result = await resultVaultRepository.getFinalizedResultById(finalizedResultId);
    if (!result) throw new Error(`Finalized result '${finalizedResultId}' not found.`);
    return syncQueueEngine.enqueueResult(result);
  }
}

export const queueResultCommand = new QueueResultCommand();
