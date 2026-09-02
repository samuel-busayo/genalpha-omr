// ============================================================
// productivityStore — State management for examiner productivity & streak stats
// ============================================================

import { create } from 'zustand';
import type { ProductivityMetrics } from '@/types/workspace';

interface ProductivityState {
  metrics: ProductivityMetrics;
  setMetrics: (metrics: ProductivityMetrics) => void;
  incrementPackagesOpened: () => void;
  incrementStudentsReviewed: () => void;
  addTimeSpent: (seconds: number) => void;
}

export const useProductivityStore = create<ProductivityState>((set) => ({
  metrics: {
    packagesOpened: 4,
    studentsReviewed: 68,
    totalTimeSeconds: 14400,
    lastActiveDate: new Date().toISOString().split('T')[0],
    streakDays: 5,
    weeklyData: [
      { day: 'Mon', count: 12 },
      { day: 'Tue', count: 18 },
      { day: 'Wed', count: 24 },
      { day: 'Thu', count: 15 },
      { day: 'Fri', count: 30 },
      { day: 'Sat', count: 5 },
      { day: 'Sun', count: 0 },
    ],
  },

  setMetrics: (metrics) => set({ metrics }),

  incrementPackagesOpened: () =>
    set((state) => ({
      metrics: { ...state.metrics, packagesOpened: state.metrics.packagesOpened + 1 },
    })),

  incrementStudentsReviewed: () =>
    set((state) => ({
      metrics: { ...state.metrics, studentsReviewed: state.metrics.studentsReviewed + 1 },
    })),

  addTimeSpent: (seconds) =>
    set((state) => ({
      metrics: { ...state.metrics, totalTimeSeconds: state.metrics.totalTimeSeconds + seconds },
    })),
}));
