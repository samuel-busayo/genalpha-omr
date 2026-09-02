// ============================================================
// ResumeWorkflow — App launch resume restoration
// ============================================================

import { resumeManager, ResumeContext } from '@/services/ResumeManager';
import { useSessionStore } from '@/store/sessionStore';
import { sessionTimer } from '@/services/SessionTimer';
import { logger } from '@/utils/logger';
import { markingSessionRepository } from '@/database/repositories/MarkingSessionRepository';

const log = logger.create('ResumeWorkflow');

export class ResumeWorkflow {
  async checkForResume(): Promise<ResumeContext | null> {
    return resumeManager.loadResumeContext();
  }

  async restoreSession(sessionId: string): Promise<void> {
    const session = await markingSessionRepository.getById(sessionId);
    if (!session) return;

    if (session.state === 'paused' || session.state === 'in_progress') {
      sessionTimer.restore(session.startedAt, session.durationSeconds);
      if (session.state === 'in_progress') {
        sessionTimer.resume();
      }
      useSessionStore.getState().setSession(session);
      log.info('Session restored from resume state', { sessionId, state: session.state });
    }
  }
}

export const resumeWorkflow = new ResumeWorkflow();
