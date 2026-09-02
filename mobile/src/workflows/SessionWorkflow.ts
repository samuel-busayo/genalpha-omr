// ============================================================
// SessionWorkflow — Full session lifecycle workflow with store integration
// ============================================================

import { sessionManager } from '@/services/SessionManager';
import { sessionTimer } from '@/services/SessionTimer';
import { resumeManager } from '@/services/ResumeManager';
import { useSessionStore } from '@/store/sessionStore';
import { logger } from '@/utils/logger';
import type { MarkingSession } from '@/types/workspace';

const log = logger.create('SessionWorkflow');

export class SessionWorkflow {
  async startSession(
    packageId: string,
    studentId: string,
    examinerId: string,
    markerName: string
  ): Promise<MarkingSession> {
    const session = await sessionManager.startSession(packageId, studentId, examinerId, markerName);

    sessionTimer.start();
    useSessionStore.getState().setSession(session);

    await resumeManager.updateResumePointer(
      packageId,
      studentId,
      session.id,
      `/marking-session/${session.id}`
    );

    log.info('SessionWorkflow: started', { sessionId: session.id });
    return session;
  }

  async pauseSession(sessionId: string): Promise<MarkingSession> {
    sessionTimer.pause();
    const elapsed = sessionTimer.getElapsedSeconds();
    const session = await sessionManager.pauseSession(sessionId, elapsed);
    useSessionStore.getState().updateState('paused');
    log.info('SessionWorkflow: paused', { sessionId, elapsed });
    return session;
  }

  async resumeSession(sessionId: string): Promise<MarkingSession> {
    const session = await sessionManager.resumeSession(sessionId);
    sessionTimer.restore(session.startedAt, session.durationSeconds);
    sessionTimer.resume();
    useSessionStore.getState().setSession(session);
    log.info('SessionWorkflow: resumed', { sessionId });
    return session;
  }

  async completeSession(sessionId: string): Promise<MarkingSession> {
    sessionTimer.pause();
    const elapsed = sessionTimer.getElapsedSeconds();
    const session = await sessionManager.completeSession(sessionId, elapsed);
    useSessionStore.getState().updateState('completed');
    await resumeManager.clearResumeState();
    log.info('SessionWorkflow: completed', { sessionId, elapsed });
    return session;
  }

  async lockSession(sessionId: string): Promise<MarkingSession> {
    const session = await sessionManager.lockSession(sessionId);
    useSessionStore.getState().updateState('locked');
    return session;
  }

  async autoSave(sessionId: string): Promise<void> {
    const elapsed = sessionTimer.getElapsedSeconds();
    await sessionManager.autoSave(sessionId, elapsed);
  }

  getFormattedTime(): string {
    return sessionTimer.formatElapsed();
  }

  getElapsedSeconds(): number {
    return sessionTimer.getElapsedSeconds();
  }

  getActiveSession(): MarkingSession | null {
    return useSessionStore.getState().activeSession;
  }
}

export const sessionWorkflow = new SessionWorkflow();
