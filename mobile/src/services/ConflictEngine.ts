// ============================================================
// ConflictEngine — Conflict detection, logging & resolution
// ============================================================

import { resultVaultRepository } from '@/database/repositories/ResultVaultRepository';
import { eventBus, EVENT_TYPES } from '@/events';
import { logger } from '@/utils/logger';
import type {
  FinalizedResult,
  ResultConflictRecord,
  ConflictType,
  ConflictResolutionState,
} from '@/types/workspace';
import * as Crypto from 'expo-crypto';

const log = logger.create('ConflictEngine');

export class ConflictEngine {
  async recordConflict(
    result: FinalizedResult,
    conflictType: ConflictType,
    serverRevision?: number,
    serverHash?: string,
    details?: Record<string, unknown>
  ): Promise<ResultConflictRecord> {
    const id = await Crypto.randomUUID();
    const conflict: ResultConflictRecord = {
      id,
      finalizedResultId: result.id,
      localRevision: result.revision,
      serverRevision,
      localHash: result.integrityHash,
      serverHash,
      conflictType,
      details,
      resolutionState: 'unresolved',
      createdAt: Date.now(),
    };

    await resultVaultRepository.saveConflict(conflict);
    await resultVaultRepository.updateResultSyncState(result.id, 'conflict');

    eventBus.publish(EVENT_TYPES.RESULT_CONFLICT_DETECTED, {
      resultId: result.id,
      conflictId: id,
      conflictType,
    });

    log.warn('Conflict recorded for result', { resultId: result.id, conflictType });
    return conflict;
  }

  async resolveConflict(
    conflictId: string,
    resolution: ConflictResolutionState
  ): Promise<void> {
    const conflicts = await resultVaultRepository.getAllConflicts();
    const conflict = conflicts.find((c) => c.id === conflictId);
    if (!conflict) throw new Error(`Conflict '${conflictId}' not found.`);

    const updated: ResultConflictRecord = {
      ...conflict,
      resolutionState: resolution,
      resolvedAt: Date.now(),
    };

    await resultVaultRepository.saveConflict(updated);

    if (resolution === 'resolved_keep_local') {
      await resultVaultRepository.updateResultSyncState(conflict.finalizedResultId, 'queued');
    } else if (resolution === 'resolved_accept_server') {
      await resultVaultRepository.updateResultSyncState(conflict.finalizedResultId, 'synced');
    }

    eventBus.publish(EVENT_TYPES.RESULT_CONFLICT_RESOLVED, { conflictId, resolution });
    log.info('Conflict resolved', { conflictId, resolution });
  }

  async getUnresolvedConflicts(): Promise<ResultConflictRecord[]> {
    return resultVaultRepository.getUnresolvedConflicts();
  }
}

export const conflictEngine = new ConflictEngine();
