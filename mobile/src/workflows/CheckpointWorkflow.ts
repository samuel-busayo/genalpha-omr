// ============================================================
// CheckpointWorkflow — Scanner session checkpoint recovery & management
// ============================================================

import { scanCheckpointRepository } from '@/database/repositories/ScanCheckpointRepository';
import type { ScanCheckpoint, CheckpointName } from '@/types/workspace';
import { logger } from '@/utils/logger';

const log = logger.create('CheckpointWorkflow');

export class CheckpointWorkflow {
  async recordCheckpoint(sessionId: string, name: CheckpointName, metadata?: Record<string, unknown>): Promise<ScanCheckpoint> {
    log.info('Checkpoint recorded', { sessionId, name });
    return scanCheckpointRepository.recordCheckpoint(sessionId, name, metadata);
  }

  async getSessionCheckpoints(sessionId: string): Promise<ScanCheckpoint[]> {
    return scanCheckpointRepository.getCheckpointsForSession(sessionId);
  }
}

export const checkpointWorkflow = new CheckpointWorkflow();
