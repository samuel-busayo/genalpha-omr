// ============================================================
// syncStore — Sync Queue state, sync progress, counts
// ============================================================

import { create } from 'zustand';
import type { ResultSyncQueueItem } from '@/types/workspace';

interface SyncState {
  queueItems: ResultSyncQueueItem[];
  isSyncing: boolean;
  currentProgress: { current: number; total: number } | null;
  counts: {
    total: number;
    pending: number;
    syncing: number;
    synced: number;
    failed: number;
    conflict: number;
  };

  setQueueItems: (items: ResultSyncQueueItem[]) => void;
  setSyncing: (isSyncing: boolean) => void;
  setProgress: (progress: { current: number; total: number } | null) => void;
  setCounts: (counts: SyncState['counts']) => void;
}

export const useSyncStore = create<SyncState>((set) => ({
  queueItems: [],
  isSyncing: false,
  currentProgress: null,
  counts: {
    total: 0,
    pending: 0,
    syncing: 0,
    synced: 0,
    failed: 0,
    conflict: 0,
  },

  setQueueItems: (queueItems) => set({ queueItems }),
  setSyncing: (isSyncing) => set({ isSyncing }),
  setProgress: (currentProgress) => set({ currentProgress }),
  setCounts: (counts) => set({ counts }),
}));
