// ============================================================
// queueStore — Student queue, filters, sort, and search state
// ============================================================

import { create } from 'zustand';
import type { QueueFilterOption, QueueSortOption } from '@/types/workspace';
import type { EnrichedStudent } from '@/services/QueueManager';

interface QueueState {
  packageId: string | null;
  allStudents: EnrichedStudent[];
  filteredStudents: EnrichedStudent[];
  searchQuery: string;
  activeFilter: QueueFilterOption;
  activeSort: QueueSortOption;
  isLoading: boolean;

  setPackageId: (id: string) => void;
  setStudents: (students: EnrichedStudent[]) => void;
  setFiltered: (students: EnrichedStudent[]) => void;
  setSearchQuery: (q: string) => void;
  setFilter: (f: QueueFilterOption) => void;
  setSort: (s: QueueSortOption) => void;
  setLoading: (v: boolean) => void;
  updateStudent: (student: EnrichedStudent) => void;
}

export const useQueueStore = create<QueueState>((set) => ({
  packageId: null,
  allStudents: [],
  filteredStudents: [],
  searchQuery: '',
  activeFilter: 'all',
  activeSort: 'alphabetical',
  isLoading: false,

  setPackageId: (id) => set({ packageId: id }),
  setStudents: (students) => set({ allStudents: students, filteredStudents: students }),
  setFiltered: (students) => set({ filteredStudents: students }),
  setSearchQuery: (q) => set({ searchQuery: q }),
  setFilter: (f) => set({ activeFilter: f }),
  setSort: (s) => set({ activeSort: s }),
  setLoading: (v) => set({ isLoading: v }),

  updateStudent: (student) =>
    set((state) => ({
      allStudents: state.allStudents.map((s) => (s.id === student.id ? student : s)),
      filteredStudents: state.filteredStudents.map((s) => (s.id === student.id ? student : s)),
    })),
}));
