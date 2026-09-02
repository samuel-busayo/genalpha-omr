// ============================================================
// resultStore — Active finalized result, revisions, & history cache
// ============================================================

import { create } from 'zustand';
import type { FinalizedResult, ResultRevision } from '@/types/workspace';

interface ResultState {
  activeResult: FinalizedResult | null;
  revisions: ResultRevision[];
  resultsHistory: FinalizedResult[];
  isLoading: boolean;
  filterStatus: string;
  searchQuery: string;

  setActiveResult: (result: FinalizedResult | null) => void;
  setRevisions: (revisions: ResultRevision[]) => void;
  setResultsHistory: (history: FinalizedResult[]) => void;
  setLoading: (loading: boolean) => void;
  setFilterStatus: (status: string) => void;
  setSearchQuery: (query: string) => void;
}

export const useResultStore = create<ResultState>((set) => ({
  activeResult: null,
  revisions: [],
  resultsHistory: [],
  isLoading: false,
  filterStatus: 'all',
  searchQuery: '',

  setActiveResult: (activeResult) => set({ activeResult }),
  setRevisions: (revisions) => set({ revisions }),
  setResultsHistory: (resultsHistory) => set({ resultsHistory }),
  setLoading: (isLoading) => set({ isLoading }),
  setFilterStatus: (filterStatus) => set({ filterStatus }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
}));
