// ============================================================
// studentStore — State management for student records
// ============================================================

import { create } from 'zustand';
import type { StudentRecord, StudentStatus } from '@/types/workspace';

interface StudentState {
  students: StudentRecord[];
  activeStudent: StudentRecord | null;
  searchQuery: string;
  statusFilter: StudentStatus | 'all';
  isLoading: boolean;

  setStudents: (students: StudentRecord[]) => void;
  setActiveStudent: (student: StudentRecord | null) => void;
  setSearchQuery: (query: string) => void;
  setStatusFilter: (filter: StudentStatus | 'all') => void;
  setIsLoading: (loading: boolean) => void;
  updateStudentStatusLocally: (id: string, status: StudentStatus, score?: number) => void;
}

export const useStudentStore = create<StudentState>((set) => ({
  students: [],
  activeStudent: null,
  searchQuery: '',
  statusFilter: 'all',
  isLoading: false,

  setStudents: (students) => set({ students }),
  setActiveStudent: (activeStudent) => set({ activeStudent }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setStatusFilter: (statusFilter) => set({ statusFilter }),
  setIsLoading: (isLoading) => set({ isLoading }),

  updateStudentStatusLocally: (id, status, score) =>
    set((state) => ({
      students: state.students.map((s) =>
        s.id === id ? { ...s, status, score: score ?? s.score } : s
      ),
      activeStudent:
        state.activeStudent?.id === id
          ? { ...state.activeStudent, status, score: score ?? state.activeStudent.score }
          : state.activeStudent,
    })),
}));
