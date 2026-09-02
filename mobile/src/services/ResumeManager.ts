// ============================================================
// ResumeManager — Restore last examiner position on app launch
// ============================================================

import { resumeStateRepository } from '@/database/repositories/ResumeStateRepository';
import { markingSessionRepository } from '@/database/repositories/MarkingSessionRepository';
import { logger } from '@/utils/logger';
import type { ResumeStateRecord, MarkingSession } from '@/types/workspace';

const log = logger.create('ResumeManager');

export interface ResumeContext {
  resumeState: ResumeStateRecord;
  activeSession?: MarkingSession;
  canResume: boolean;
  targetPath: string;
}

export class ResumeManager {
  async loadResumeContext(): Promise<ResumeContext | null> {
    const state = await resumeStateRepository.load();
    if (!state || !state.lastSessionId) return null;

    const session = await markingSessionRepository.getById(state.lastSessionId);
    const canResume = !!session && (session.state === 'paused' || session.state === 'in_progress');
    const targetPath = state.lastScreenPath ?? (session ? `/marking-session/${session.id}` : '/dashboard');

    log.info('Resume context loaded', {
      sessionId: state.lastSessionId,
      canResume,
      targetPath,
    });

    return { resumeState: state, activeSession: session ?? undefined, canResume, targetPath };
  }

  async updateResumePointer(
    packageId: string,
    studentId: string,
    sessionId: string,
    screenPath: string,
    question = 1
  ): Promise<void> {
    await resumeStateRepository.save({
      lastPackageId: packageId,
      lastStudentId: studentId,
      lastSessionId: sessionId,
      lastScreenPath: screenPath,
      lastQuestion: question,
    });
    log.debug('Resume pointer updated', { sessionId });
  }

  async clearResumeState(): Promise<void> {
    await resumeStateRepository.clear();
    log.info('Resume state cleared');
  }
}

export const resumeManager = new ResumeManager();
