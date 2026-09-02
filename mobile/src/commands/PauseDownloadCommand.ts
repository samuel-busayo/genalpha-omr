// ============================================================
// PauseDownloadCommand — Command to pause active package download
// ============================================================

import type { Command } from './Command';
import { downloadManager } from '@/services/DownloadManager';
import { eventBus, EVENT_TYPES } from '@/events';

export class PauseDownloadCommand implements Command<void, string> {
  async execute(downloadId: string): Promise<void> {
    await downloadManager.pauseDownload(downloadId);
    eventBus.publish(EVENT_TYPES.DOWNLOAD_PAUSED, { downloadId });
  }
}

export const pauseDownloadCommand = new PauseDownloadCommand();
