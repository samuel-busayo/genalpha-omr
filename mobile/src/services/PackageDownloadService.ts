// ============================================================
// PackageDownloadService — Orchestrates server metadata requests, package streaming, and download triggers
// ============================================================

import { downloadQueue } from './DownloadQueue';
import { downloadManager } from './DownloadManager';
import { eventBus, EVENT_TYPES } from '@/events';
import { logger } from '@/utils/logger';

const log = logger.create('PackageDownloadService');

export class PackageDownloadService {
  async initiatePackageDownload(packageId: string, title: string, url: string): Promise<string> {
    log.info('Initiating package download request', { packageId, title });

    const item = await downloadQueue.enqueue(packageId, title, url);
    eventBus.publish(EVENT_TYPES.DOWNLOAD_STARTED, { id: item.id, packageId, title });

    // Trigger manager processing
    downloadManager.processQueue();

    return item.id;
  }
}

export const packageDownloadService = new PackageDownloadService();
