// ============================================================
// reviewStore — Interactive review navigation & question selection
// ============================================================

import { create } from 'zustand';

interface ReviewState {
  selectedQuestionNumber: number;
  filterMode: 'all' | 'flagged' | 'corrected' | 'voided';

  setSelectedQuestion: (q: number) => void;
  setFilterMode: (mode: 'all' | 'flagged' | 'corrected' | 'voided') => void;
}

export const useReviewStore = create<ReviewState>((set) => ({
  selectedQuestionNumber: 1,
  filterMode: 'all',

  setSelectedQuestion: (selectedQuestionNumber) => set({ selectedQuestionNumber }),
  setFilterMode: (filterMode) => set({ filterMode }),
}));
