// ============================================================
// AddSessionNoteCommand — Attach a structured note to a marking session
// ============================================================

import type { Command } from './Command';
import { markingSessionRepository } from '@/database/repositories/MarkingSessionRepository';
import { sessionHistoryService } from '@/services/SessionHistoryService';
import { eventBus, EVENT_TYPES } from '@/events';

export interface AddSessionNotePayload {
  sessionId: string;
  studentId: string;
  packageId: string;
  category: string;
  content: string;
}

export class AddSessionNoteCommand implements Command<void, AddSessionNotePayload> {
  async execute(payload: AddSessionNotePayload): Promise<void> {
    const session = await markingSessionRepository.getById(payload.sessionId);
    if (!session) throw new Error(`Session not found: ${payload.sessionId}`);

    const noteText = `[${payload.category.toUpperCase()}] ${payload.content}`;
    const combined = session.notes
      ? `${session.notes}\n${noteText}`
      : noteText;

    await markingSessionRepository.updateState(payload.sessionId, session.state, {
      notes: combined,
    });

    await sessionHistoryService.recordStudentAction(
      payload.studentId,
      payload.packageId,
      'note_added',
      `Note added — ${payload.category}: ${payload.content}`,
      payload.sessionId,
      { category: payload.category, content: payload.content }
    );

    eventBus.publish(EVENT_TYPES.SESSION_NOTE_ADDED, {
      sessionId: payload.sessionId,
      category: payload.category,
    });
  }
}

export const addSessionNoteCommand = new AddSessionNoteCommand();
