// ============================================================
// CameraSession — Manage active scanning session state
// ============================================================

import { scanSessionRepository } from '@/database/repositories/ScanSessionRepository';
import { scanCheckpointRepository } from '@/database/repositories/ScanCheckpointRepository';
import { eventBus, EVENT_TYPES } from '@/events';
import { logger } from '@/utils/logger';
import type { ScanSession, ScanSessionState, QRPayload } from '@/types/workspace';
import * as Crypto from 'expo-crypto';

const log = logger.create('CameraSession');

export class CameraSession {
  private activeSession: ScanSession | null = null;

  async startSession(studentId: string, packageId: string, markingSessionId?: string): Promise<ScanSession> {
    const id = await Crypto.randomUUID();
    const session: ScanSession = {
      id,
      studentId,
      packageId,
      markingSessionId,
      state: 'initializing',
      startedAt: Date.now(),
      attemptCount: 0,
    };

    await scanSessionRepository.save(session);
    await scanCheckpointRepository.recordCheckpoint(id, 'camera_ready');

    this.activeSession = session;
    eventBus.publish(EVENT_TYPES.CAMERA_STARTED, { sessionId: id, studentId, packageId });
    log.info('Camera session started', { sessionId: id });
    return session;
  }

  async transitionState(state: ScanSessionState, extra?: Partial<ScanSession>): Promise<ScanSession> {
    if (!this.activeSession) throw new Error('No active camera session');

    await scanSessionRepository.updateState(this.activeSession.id, state, extra);
    this.activeSession = {
      ...this.activeSession,
      state,
      ...extra,
    };

    log.debug('Camera session transition', { sessionId: this.activeSession.id, state });
    return this.activeSession;
  }

  async recordCheckpoint(name: Parameters<typeof scanCheckpointRepository.recordCheckpoint>[1], metadata?: Record<string, unknown>): Promise<void> {
    if (!this.activeSession) return;
    await scanCheckpointRepository.recordCheckpoint(this.activeSession.id, name, metadata);
    eventBus.publish(EVENT_TYPES.CHECKPOINT_REACHED, { sessionId: this.activeSession.id, checkpoint: name });
  }

  async attachQRPayload(payload: QRPayload): Promise<void> {
    if (!this.activeSession) return;
    await scanSessionRepository.updateState(this.activeSession.id, this.activeSession.state, { qrPayload: payload });
    this.activeSession.qrPayload = payload;
    eventBus.publish(EVENT_TYPES.QR_DETECTED, { sessionId: this.activeSession.id, payload });
  }

  async stopSession(): Promise<void> {
    if (!this.activeSession) return;
    const id = this.activeSession.id;
    await scanSessionRepository.updateState(id, 'completed', { completedAt: Date.now() });
    this.activeSession = null;
    eventBus.publish(EVENT_TYPES.CAMERA_STOPPED, { sessionId: id });
    log.info('Camera session stopped', { sessionId: id });
  }

  getActiveSession(): ScanSession | null {
    return this.activeSession;
  }
}

export const cameraSession = new CameraSession();
