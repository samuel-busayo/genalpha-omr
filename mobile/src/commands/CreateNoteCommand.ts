// ============================================================
// CreateNoteCommand — Creates an examiner note for a student
// ============================================================

import type { Command } from './Command';
import { eventBus, EVENT_TYPES } from '@/events';
import { notesRepository } from '@/database/repositories/NotesRepository';
import { useNotesStore } from '@/store/notesStore';
import type { ExaminerNote, NoteType } from '@/types/workspace';
import * as Crypto from 'expo-crypto';

export interface CreateNotePayload {
  studentId: string;
  packageId: string;
  noteType: NoteType;
  content: string;
}

export class CreateNoteCommand implements Command<ExaminerNote, CreateNotePayload> {
  async execute(payload: CreateNotePayload): Promise<ExaminerNote> {
    const note: ExaminerNote = {
      id: await Crypto.randomUUID(),
      studentId: payload.studentId,
      packageId: payload.packageId,
      noteType: payload.noteType,
      content: payload.content,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    await notesRepository.save(note);
    useNotesStore.getState().addNote(note);

    eventBus.publish(EVENT_TYPES.NOTES_SAVED, { noteId: note.id, studentId: note.studentId });
    return note;
  }
}

export const createNoteCommand = new CreateNoteCommand();
