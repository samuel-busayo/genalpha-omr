// ============================================================
// DownloadQueue — Reactive queue manager for package downloads
// ============================================================

import { DownloadItemEntity, DownloadStatus } from '@/domain/package/models/entities/DownloadItemEntity';
import { downloadRepository } from '@/database/repositories/DownloadRepository';
import { logger } from '@/utils/logger';
import * as Crypto from 'expo-crypto';

const log = logger.create('DownloadQueue');

export class DownloadQueue {
  private queue: DownloadItemEntity[] = [];

  async loadQueue(): Promise<DownloadItemEntity[]> {
    this.queue = await downloadRepository.getAll();
    return this.queue;
  }

  async enqueue(packageId: string, packageTitle: string, url: string, totalBytes: number = 15000000): Promise<DownloadItemEntity> {
    const item = new DownloadItemEntity({
      id: await Crypto.randomUUID(),
      packageId,
      packageTitle,
      url,
      status: 'waiting',
      bytesDownloaded: 0,
      totalBytes,
      speedBps: 0,
      etaSeconds: 0,
      priority: 1,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    await downloadRepository.save(item);
    this.queue.unshift(item);
    log.info('Enqueued download item', { id: item.id, packageTitle });
    return item;
  }

  async updateItemStatus(id: string, status: DownloadStatus, errorMessage?: string): Promise<void> {
    const item = this.queue.find((i) => i.id === id);
    if (item) {
      item.status = status;
      if (errorMessage) item.errorMessage = errorMessage;
      item.updatedAt = Date.now();
      await downloadRepository.save(item);
      log.info('Updated download item status', { id, status });
    }
  }

  getQueue(): DownloadItemEntity[] {
    return this.queue;
  }
}

export const downloadQueue = new DownloadQueue();
