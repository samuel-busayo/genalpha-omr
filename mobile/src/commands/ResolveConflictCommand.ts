// ============================================================
// ResolveConflictCommand — Resolve sync conflict record
// ============================================================

import type { Command } from './Command';
import { conflictEngine } from '@/services/ConflictEngine';
import type { ConflictResolutionState } from '@/types/workspace';

export interface ResolveConflictPayload {
  conflictId: string;
  resolution: ConflictResolutionState;
}

export class ResolveConflictCommand implements Command<void, ResolveConflictPayload> {
  async execute({ conflictId, resolution }: ResolveConflictPayload): Promise<void> {
    await conflictEngine.resolveConflict(conflictId, resolution);
  }
}

export const resolveConflictCommand = new ResolveConflictCommand();
