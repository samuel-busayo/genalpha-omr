// ============================================================
// ConflictResolutionWorkflow — Conflict querying & manual resolution orchestration
// ============================================================

import { resolveConflictCommand } from '@/commands/ResolveConflictCommand';
import { resultVaultRepository } from '@/database/repositories/ResultVaultRepository';
import { useConflictStore } from '@/store/conflictStore';
import type { ConflictResolutionState } from '@/types/workspace';
import { logger } from '@/utils/logger';

const log = logger.create('ConflictResolutionWorkflow');

export class ConflictResolutionWorkflow {
  async loadConflicts(): Promise<void> {
    useConflictStore.getState().setLoading(true);
    try {
      const conflicts = await resultVaultRepository.getAllConflicts();
      useConflictStore.getState().setConflicts(conflicts);
      log.info('Loaded conflicts', { count: conflicts.length });
    } finally {
      useConflictStore.getState().setLoading(false);
    }
  }

  async resolveConflict(conflictId: string, resolution: ConflictResolutionState): Promise<void> {
    await resolveConflictCommand.execute({ conflictId, resolution });
    await this.loadConflicts();
  }
}

export const conflictResolutionWorkflow = new ConflictResolutionWorkflow();
