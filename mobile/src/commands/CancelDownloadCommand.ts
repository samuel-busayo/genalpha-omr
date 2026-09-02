// ============================================================
// CancelDownloadCommand — Command to cancel active download
// ============================================================

import type { Command } from './Command';
import { downloadManager } from '@/services/DownloadManager';
import { eventBus, EVENT_TYPES } from '@/events';

export class CancelDownloadCommand implements Command<void, string> {
  async execute(downloadId: string): Promise<void> {
    await downloadManager.cancelDownload(downloadId);
    eventBus.publish(EVENT_TYPES.DOWNLOAD_CANCELLED, { downloadId });
  }
}

export const cancelDownloadCommand = new CancelDownloadCommand();
