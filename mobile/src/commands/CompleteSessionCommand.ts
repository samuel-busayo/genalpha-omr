// ============================================================
// CompleteSessionCommand — Mark a session as completed
// ============================================================

import type { Command } from './Command';
import { sessionManager } from '@/services/SessionManager';
import type { MarkingSession } from '@/types/workspace';

export interface CompleteSessionPayload {
  sessionId: string;
  durationSeconds: number;
}

export class CompleteSessionCommand implements Command<MarkingSession, CompleteSessionPayload> {
  async execute({ sessionId, durationSeconds }: CompleteSessionPayload): Promise<MarkingSession> {
    return sessionManager.completeSession(sessionId, durationSeconds);
  }
}

export const completeSessionCommand = new CompleteSessionCommand();
