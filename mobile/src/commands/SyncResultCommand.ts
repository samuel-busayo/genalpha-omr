// ============================================================
// SyncResultCommand — Synchronize single finalized result with backend
// ============================================================

import type { Command } from './Command';
import { syncEngine } from '@/services/SyncEngine';

export class SyncResultCommand implements Command<boolean, string> {
  async execute(finalizedResultId: string): Promise<boolean> {
    return syncEngine.syncResult(finalizedResultId);
  }
}

export const syncResultCommand = new SyncResultCommand();
