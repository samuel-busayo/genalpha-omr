// ============================================================
// SyncAllResultsCommand — Synchronize all pending results in queue
// ============================================================

import type { Command } from './Command';
import { syncEngine } from '@/services/SyncEngine';

export interface SyncAllSummary {
  total: number;
  synced: number;
  failed: number;
}

export class SyncAllResultsCommand implements Command<SyncAllSummary, void> {
  async execute(): Promise<SyncAllSummary> {
    return syncEngine.syncAllPending();
  }
}

export const syncAllResultsCommand = new SyncAllResultsCommand();
