// ============================================================
// downloadStore — State management for download queue, progress, speed, ETA
// ============================================================

import { create } from 'zustand';
import { DownloadItemEntity } from '@/domain/package/models/entities/DownloadItemEntity';

interface DownloadState {
  queue: DownloadItemEntity[];
  activeDownload: DownloadItemEntity | null;
  totalSpeedBps: number;

  setQueue: (items: DownloadItemEntity[]) => void;
  updateItem: (item: DownloadItemEntity) => void;
  removeItem: (id: string) => void;
}

export const useDownloadStore = create<DownloadState>((set) => ({
  queue: [],
  activeDownload: null,
  totalSpeedBps: 0,

  setQueue: (queue) => {
    const active = queue.find((i) => i.status === 'downloading') || null;
    const speed = queue.reduce((acc, i) => acc + i.speedBps, 0);
    set({ queue, activeDownload: active, totalSpeedBps: speed });
  },

  updateItem: (item) =>
    set((state) => {
      const updatedQueue = state.queue.map((i) => (i.id === item.id ? item : i));
      if (!updatedQueue.some((i) => i.id === item.id)) {
        updatedQueue.unshift(item);
      }
      const active = updatedQueue.find((i) => i.status === 'downloading') || null;
      const speed = updatedQueue.reduce((acc, i) => acc + i.speedBps, 0);
      return { queue: updatedQueue, activeDownload: active, totalSpeedBps: speed };
    }),

  removeItem: (id) =>
    set((state) => {
      const updatedQueue = state.queue.filter((i) => i.id !== id);
      const active = updatedQueue.find((i) => i.status === 'downloading') || null;
      const speed = updatedQueue.reduce((acc, i) => acc + i.speedBps, 0);
      return { queue: updatedQueue, activeDownload: active, totalSpeedBps: speed };
    }),
}));
