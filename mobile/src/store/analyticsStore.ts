// ============================================================
// analyticsStore — Queue aggregate statistics state
// ============================================================

import { create } from 'zustand';
import type { QueueStatistics } from '@/types/workspace';

interface AnalyticsState {
  statsByPackage: Record<string, QueueStatistics>;
  setStats: (packageId: string, stats: QueueStatistics) => void;
}

export const useAnalyticsStore = create<AnalyticsState>((set) => ({
  statsByPackage: {},

  setStats: (packageId, stats) =>
    set((state) => ({
      statsByPackage: { ...state.statsByPackage, [packageId]: stats },
    })),
}));
