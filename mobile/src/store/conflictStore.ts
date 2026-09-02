// ============================================================
// conflictStore — Persistent sync conflicts state
// ============================================================

import { create } from 'zustand';
import type { ResultConflictRecord } from '@/types/workspace';

interface ConflictState {
  conflicts: ResultConflictRecord[];
  activeConflict: ResultConflictRecord | null;
  isLoading: boolean;

  setConflicts: (conflicts: ResultConflictRecord[]) => void;
  setActiveConflict: (conflict: ResultConflictRecord | null) => void;
  setLoading: (loading: boolean) => void;
}

export const useConflictStore = create<ConflictState>((set) => ({
  conflicts: [],
  activeConflict: null,
  isLoading: false,

  setConflicts: (conflicts) => set({ conflicts }),
  setActiveConflict: (activeConflict) => set({ activeConflict }),
  setLoading: (isLoading) => set({ isLoading }),
}));
