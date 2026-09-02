// ============================================================
// PauseSessionCommand — Pause an in-progress marking session
// ============================================================

import type { Command } from './Command';
import { sessionManager } from '@/services/SessionManager';
import type { MarkingSession } from '@/types/workspace';

export interface PauseSessionPayload {
  sessionId: string;
  durationSeconds: number;
}

export class PauseSessionCommand implements Command<MarkingSession, PauseSessionPayload> {
  async execute({ sessionId, durationSeconds }: PauseSessionPayload): Promise<MarkingSession> {
    return sessionManager.pauseSession(sessionId, durationSeconds);
  }
}

export const pauseSessionCommand = new PauseSessionCommand();
