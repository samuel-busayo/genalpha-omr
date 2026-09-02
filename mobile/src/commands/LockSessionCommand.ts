// ============================================================
// LockSessionCommand — Lock a completed session permanently
// ============================================================

import type { Command } from './Command';
import { sessionManager } from '@/services/SessionManager';
import type { MarkingSession } from '@/types/workspace';

export class LockSessionCommand implements Command<MarkingSession, string> {
  async execute(sessionId: string): Promise<MarkingSession> {
    return sessionManager.lockSession(sessionId);
  }
}

export const lockSessionCommand = new LockSessionCommand();
