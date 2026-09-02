// ============================================================
// SessionHistoryService — Writes immutable history & event journal entries
// ============================================================

import { studentHistoryRepository } from '@/database/repositories/StudentHistoryRepository';
import { markingSessionRepository } from '@/database/repositories/MarkingSessionRepository';
import type { MarkingSession, MarkingSessionState } from '@/types/workspace';
import { logger } from '@/utils/logger';

const log = logger.create('SessionHistoryService');

export class SessionHistoryService {
  async recordSessionEvent(
    session: MarkingSession,
    eventType: string,
    fromState: MarkingSessionState,
    toState: MarkingSessionState,
    payload?: Record<string, unknown>
  ): Promise<void> {
    await markingSessionRepository.logEvent({
      sessionId: session.id,
      eventType,
      fromState,
      toState,
      payload,
      createdAt: Date.now(),
    });

    await studentHistoryRepository.append({
      studentId: session.studentId,
      packageId: session.packageId,
      sessionId: session.id,
      eventType,
      description: `Session ${eventType}: ${fromState} → ${toState}`,
      metadata: payload,
      createdAt: Date.now(),
    });

    log.debug('Session history recorded', { sessionId: session.id, eventType });
  }

  async recordStudentAction(
    studentId: string,
    packageId: string,
    eventType: string,
    description: string,
    sessionId?: string,
    metadata?: Record<string, unknown>
  ): Promise<void> {
    await studentHistoryRepository.append({
      studentId,
      packageId,
      sessionId,
      eventType,
      description,
      metadata,
      createdAt: Date.now(),
    });
  }
}

export const sessionHistoryService = new SessionHistoryService();
