// ============================================================
// studentFlagStore — Per-student flags cache
// ============================================================

import { create } from 'zustand';
import type { StudentFlagRecord } from '@/types/workspace';

interface StudentFlagState {
  flagsByStudent: Record<string, StudentFlagRecord[]>;
  setFlags: (studentId: string, flags: StudentFlagRecord[]) => void;
  addFlag: (flag: StudentFlagRecord) => void;
  removeFlag: (studentId: string, flagId: string) => void;
}

export const useStudentFlagStore = create<StudentFlagState>((set) => ({
  flagsByStudent: {},

  setFlags: (studentId, flags) =>
    set((state) => ({
      flagsByStudent: { ...state.flagsByStudent, [studentId]: flags },
    })),

  addFlag: (flag) =>
    set((state) => {
      const existing = state.flagsByStudent[flag.studentId] ?? [];
      return {
        flagsByStudent: {
          ...state.flagsByStudent,
          [flag.studentId]: [...existing, flag],
        },
      };
    }),

  removeFlag: (studentId, flagId) =>
    set((state) => ({
      flagsByStudent: {
        ...state.flagsByStudent,
        [studentId]: (state.flagsByStudent[studentId] ?? []).filter((f) => f.id !== flagId),
      },
    })),
}));
