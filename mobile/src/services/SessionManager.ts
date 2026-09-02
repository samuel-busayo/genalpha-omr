// ============================================================
// SessionManager — Full marking session lifecycle orchestration
// ============================================================

import { markingSessionRepository } from '@/database/repositories/MarkingSessionRepository';
import { sessionValidator } from './SessionValidator';
import { sessionHistoryService } from './SessionHistoryService';
import { resumeStateRepository } from '@/database/repositories/ResumeStateRepository';
import { eventBus, EVENT_TYPES } from '@/events';
import { logger } from '@/utils/logger';
import type { MarkingSession, MarkingSessionState } from '@/types/workspace';
import * as Crypto from 'expo-crypto';

const log = logger.create('SessionManager');

export class SessionManager {
  // ── Start ─────────────────────────────────────────────────────────────────
  async startSession(
    packageId: string,
    studentId: string,
    examinerId: string,
    markerName: string
  ): Promise<MarkingSession> {
    const validation = await sessionValidator.canStartSession(studentId, packageId);
    if (!validation.valid) throw new Error(validation.reason);

    // Check if we can resume a paused session
    const existing = await markingSessionRepository.getByStudentId(studentId);
    if (existing && existing.state === 'paused') {
      log.info('Resuming existing paused session', { sessionId: existing.id });
      return this.resumeSession(existing.id);
    }

    const session: MarkingSession = {
      id: await Crypto.randomUUID(),
      packageId,
      studentId,
      examId: `exam-${packageId}`,
      examinerId,
      markerName,
      startedAt: Date.now(),
      lastActiveAt: Date.now(),
      state: 'in_progress',
      durationSeconds: 0,
      revisionCount: 0,
      currentQuestion: 1,
      isLocked: false,
    };

    await markingSessionRepository.save(session);
    await sessionHistoryService.recordSessionEvent(session, 'session_started', 'ready', 'in_progress');
    await resumeStateRepository.save({
      lastPackageId: packageId,
      lastStudentId: studentId,
      lastSessionId: session.id,
      lastScreenPath: `/marking-session/${session.id}`,
      lastQuestion: 1,
    });

    eventBus.publish(EVENT_TYPES.SESSION_STARTED, { sessionId: session.id, studentId, packageId });
    log.info('Session started', { sessionId: session.id });
    return session;
  }

  // ── Pause ──────────────────────────────────────────────────────────────────
  async pauseSession(sessionId: string, durationSeconds: number): Promise<MarkingSession> {
    const session = await this._getOrThrow(sessionId);
    const check = sessionValidator.canTransitionState(session.state, 'paused');
    if (!check.valid) throw new Error(check.reason);

    await markingSessionRepository.updateState(sessionId, 'paused', { durationSeconds });
    const updated = { ...session, state: 'paused' as MarkingSessionState, durationSeconds };
    await sessionHistoryService.recordSessionEvent(updated, 'session_paused', 'in_progress', 'paused');

    eventBus.publish(EVENT_TYPES.SESSION_PAUSED, { sessionId });
    log.info('Session paused', { sessionId });
    return updated;
  }

  // ── Resume ─────────────────────────────────────────────────────────────────
  async resumeSession(sessionId: string): Promise<MarkingSession> {
    const session = await this._getOrThrow(sessionId);
    const check = sessionValidator.canTransitionState(session.state, 'in_progress');
    if (!check.valid) throw new Error(check.reason);

    await markingSessionRepository.updateState(sessionId, 'in_progress');
    const updated = { ...session, state: 'in_progress' as MarkingSessionState, lastActiveAt: Date.now() };
    await sessionHistoryService.recordSessionEvent(updated, 'session_resumed', 'paused', 'in_progress');

    eventBus.publish(EVENT_TYPES.SESSION_RESUMED, { sessionId });
    log.info('Session resumed', { sessionId });
    return updated;
  }

  // ── Complete ───────────────────────────────────────────────────────────────
  async completeSession(sessionId: string, durationSeconds: number): Promise<MarkingSession> {
    const session = await this._getOrThrow(sessionId);
    const check = sessionValidator.canTransitionState(session.state, 'completed');
    if (!check.valid) throw new Error(check.reason);

    const completedAt = Date.now();
    await markingSessionRepository.updateState(sessionId, 'completed', { durationSeconds, completedAt });
    const updated = { ...session, state: 'completed' as MarkingSessionState, completedAt, durationSeconds };
    await sessionHistoryService.recordSessionEvent(updated, 'session_completed', session.state, 'completed');

    eventBus.publish(EVENT_TYPES.SESSION_COMPLETED, { sessionId, studentId: session.studentId });
    log.info('Session completed', { sessionId });
    return updated;
  }

  // ── Lock ───────────────────────────────────────────────────────────────────
  async lockSession(sessionId: string): Promise<MarkingSession> {
    const session = await this._getOrThrow(sessionId);
    const check = sessionValidator.canTransitionState(session.state, 'locked');
    if (!check.valid) throw new Error(check.reason);

    await markingSessionRepository.updateState(sessionId, 'locked', { isLocked: true });
    const updated = { ...session, state: 'locked' as MarkingSessionState, isLocked: true };
    await sessionHistoryService.recordSessionEvent(updated, 'session_locked', 'completed', 'locked');

    eventBus.publish(EVENT_TYPES.SESSION_LOCKED, { sessionId });
    log.info('Session locked', { sessionId });
    return updated;
  }

  // ── Auto-save ──────────────────────────────────────────────────────────────
  async autoSave(sessionId: string, durationSeconds: number, currentQuestion?: number): Promise<void> {
    await markingSessionRepository.updateState(sessionId, 'in_progress', {
      durationSeconds,
      currentQuestion,
    });
    log.debug('Session auto-saved', { sessionId, durationSeconds });
  }

  // ── Helpers ────────────────────────────────────────────────────────────────
  private async _getOrThrow(sessionId: string): Promise<MarkingSession> {
    const session = await markingSessionRepository.getById(sessionId);
    if (!session) throw new Error(`Session not found: ${sessionId}`);
    return session;
  }

  async getSession(sessionId: string): Promise<MarkingSession | null> {
    return markingSessionRepository.getById(sessionId);
  }

  async getStudentSession(studentId: string): Promise<MarkingSession | null> {
    return markingSessionRepository.getByStudentId(studentId);
  }
}

export const sessionManager = new SessionManager();
