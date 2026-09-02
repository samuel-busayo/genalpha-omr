// ============================================================
// DownloadManager — Queue prioritization, speed calculation, ETA, and bandwidth manager
// ============================================================

import { downloadQueue } from './DownloadQueue';
import { DownloadItemEntity } from '@/domain/package/models/entities/DownloadItemEntity';
import { downloadRepository } from '@/database/repositories/DownloadRepository';
import { useDownloadStore } from '@/store/downloadStore';
import { logger } from '@/utils/logger';

const log = logger.create('DownloadManager');

export class DownloadManager {
  private isProcessing = false;

  async processQueue(): Promise<void> {
    if (this.isProcessing) return;
    this.isProcessing = true;

    try {
      const items = await downloadQueue.loadQueue();
      useDownloadStore.getState().setQueue(items);

      const waitingItem = items.find((i) => i.status === 'waiting');
      if (waitingItem) {
        log.info('Starting queued download', { id: waitingItem.id });
        await this.simulateDownload(waitingItem);
      }
    } finally {
      this.isProcessing = false;
    }
  }

  async simulateDownload(item: DownloadItemEntity): Promise<void> {
    item.status = 'downloading';
    await downloadRepository.save(item);
    useDownloadStore.getState().updateItem(item);

    const totalChunks = 10;
    const chunkSize = Math.floor(item.totalBytes / totalChunks);
    const speedBps = 1500000; // ~1.5 MB/s

    for (let i = 1; i <= totalChunks; i++) {
      const currentStatus = item.status as string;
      if (currentStatus === 'paused' || currentStatus === 'cancelled') {
        log.info('Download state interrupted', { id: item.id, status: item.status });
        return;
      }

      await new Promise((r) => setTimeout(r, 200)); // simulate chunk stream delay
      const downloaded = i * chunkSize;
      item.updateProgress(downloaded, item.totalBytes, speedBps);
      await downloadRepository.save(item);
      useDownloadStore.getState().updateItem(item);
    }

    item.status = 'verifying';
    await downloadRepository.save(item);
    useDownloadStore.getState().updateItem(item);
  }

  async pauseDownload(id: string): Promise<void> {
    const queue = downloadQueue.getQueue();
    const item = queue.find((i) => i.id === id);
    if (item) {
      item.pause();
      await downloadRepository.save(item);
      useDownloadStore.getState().updateItem(item);
      log.info('Paused download task', { id });
    }
  }

  async resumeDownload(id: string): Promise<void> {
    const queue = downloadQueue.getQueue();
    const item = queue.find((i) => i.id === id);
    if (item) {
      item.resume();
      await downloadRepository.save(item);
      useDownloadStore.getState().updateItem(item);
      log.info('Resumed download task', { id });
      this.processQueue();
    }
  }

  async cancelDownload(id: string): Promise<void> {
    const queue = downloadQueue.getQueue();
    const item = queue.find((i) => i.id === id);
    if (item) {
      item.cancel();
      await downloadRepository.save(item);
      useDownloadStore.getState().updateItem(item);
      log.info('Cancelled download task', { id });
    }
  }
}

export const downloadManager = new DownloadManager();
