// ============================================================
// ResumeSessionCommand — Resume a paused marking session
// ============================================================

import type { Command } from './Command';
import { sessionManager } from '@/services/SessionManager';
import type { MarkingSession } from '@/types/workspace';

export class ResumeSessionCommand implements Command<MarkingSession, string> {
  async execute(sessionId: string): Promise<MarkingSession> {
    return sessionManager.resumeSession(sessionId);
  }
}

export const resumeSessionCommand = new ResumeSessionCommand();
