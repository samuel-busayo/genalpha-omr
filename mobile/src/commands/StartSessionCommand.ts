// ============================================================
// StartSessionCommand — Begin a marking session for a student
// ============================================================

import type { Command } from './Command';
import { sessionManager } from '@/services/SessionManager';
import type { MarkingSession } from '@/types/workspace';

export interface StartSessionPayload {
  packageId: string;
  studentId: string;
  examinerId: string;
  markerName: string;
}

export class StartSessionCommand implements Command<MarkingSession, StartSessionPayload> {
  async execute(payload: StartSessionPayload): Promise<MarkingSession> {
    return sessionManager.startSession(
      payload.packageId,
      payload.studentId,
      payload.examinerId,
      payload.markerName
    );
  }
}

export const startSessionCommand = new StartSessionCommand();
