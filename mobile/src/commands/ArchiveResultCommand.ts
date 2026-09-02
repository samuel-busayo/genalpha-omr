// ============================================================
// ArchiveResultCommand — Mark finalized result state as archived
// ============================================================

import type { Command } from './Command';
import { resultVaultRepository } from '@/database/repositories/ResultVaultRepository';
import { eventBus, EVENT_TYPES } from '@/events';

export class ArchiveResultCommand implements Command<void, string> {
  async execute(finalizedResultId: string): Promise<void> {
    await resultVaultRepository.updateResultSyncState(finalizedResultId, 'archived');
    eventBus.publish(EVENT_TYPES.RESULT_ARCHIVED, { resultId: finalizedResultId });
  }
}

export const archiveResultCommand = new ArchiveResultCommand();
