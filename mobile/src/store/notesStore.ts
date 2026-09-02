// ============================================================
// notesStore — State management for examiner notes
// ============================================================

import { create } from 'zustand';
import type { ExaminerNote } from '@/types/workspace';

interface NotesState {
  notesByStudent: Record<string, ExaminerNote[]>;
  isLoading: boolean;

  setStudentNotes: (studentId: string, notes: ExaminerNote[]) => void;
  addNote: (note: ExaminerNote) => void;
  deleteNote: (studentId: string, noteId: string) => void;
  setIsLoading: (loading: boolean) => void;
}

export const useNotesStore = create<NotesState>((set) => ({
  notesByStudent: {},
  isLoading: false,

  setStudentNotes: (studentId, notes) =>
    set((state) => ({
      notesByStudent: { ...state.notesByStudent, [studentId]: notes },
    })),

  addNote: (note) =>
    set((state) => {
      const existing = state.notesByStudent[note.studentId] || [];
      return {
        notesByStudent: {
          ...state.notesByStudent,
          [note.studentId]: [note, ...existing],
        },
      };
    }),

  deleteNote: (studentId, noteId) =>
    set((state) => {
      const existing = state.notesByStudent[studentId] || [];
      return {
        notesByStudent: {
          ...state.notesByStudent,
          [studentId]: existing.filter((n) => n.id !== noteId),
        },
      };
    }),

  setIsLoading: (isLoading) => set({ isLoading }),
}));
