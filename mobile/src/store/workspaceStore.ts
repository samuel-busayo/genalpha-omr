// ============================================================
// workspaceStore — State management for active workspace, resume cards, breadcrumbs
// ============================================================

import { create } from 'zustand';
import type { PackageRecord, StudentRecord, ActivityRecord } from '@/types/workspace';

export interface ResumeState {
  packageRecord: PackageRecord;
  lastStudent: StudentRecord;
  completionPercent: number;
}

interface WorkspaceState {
  resumeState: ResumeState | null;
  breadcrumbs: string[];
  recentActivities: ActivityRecord[];
  searchHistory: string[];
  isDashboardAnimated: boolean;

  setResumeState: (resume: ResumeState | null) => void;
  setBreadcrumbs: (crumbs: string[]) => void;
  setRecentActivities: (activities: ActivityRecord[]) => void;
  addRecentActivity: (activity: ActivityRecord) => void;
  addSearchQueryToHistory: (query: string) => void;
  setIsDashboardAnimated: (animated: boolean) => void;
}

export const useWorkspaceStore = create<WorkspaceState>((set) => ({
  resumeState: null,
  breadcrumbs: ['Dashboard'],
  recentActivities: [],
  searchHistory: ['Mathematics 101', 'Form 4B', 'Samuel Okafor', 'Term 2 Final'],
  isDashboardAnimated: false,

  setResumeState: (resumeState) => set({ resumeState }),
  setBreadcrumbs: (breadcrumbs) => set({ breadcrumbs }),
  setRecentActivities: (recentActivities) => set({ recentActivities }),
  addRecentActivity: (activity) =>
    set((state) => ({
      recentActivities: [activity, ...state.recentActivities.slice(0, 19)],
    })),
  addSearchQueryToHistory: (query) =>
    set((state) => {
      if (!query.trim()) return state;
      const filtered = state.searchHistory.filter((q) => q.toLowerCase() !== query.toLowerCase());
      return { searchHistory: [query.trim(), ...filtered.slice(0, 9)] };
    }),
  setIsDashboardAnimated: (isDashboardAnimated) => set({ isDashboardAnimated }),
}));
