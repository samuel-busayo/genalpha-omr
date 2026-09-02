// ============================================================
// ResumeDownloadCommand — Command to resume paused package download
// ============================================================

import type { Command } from './Command';
import { downloadManager } from '@/services/DownloadManager';
import { eventBus, EVENT_TYPES } from '@/events';

export class ResumeDownloadCommand implements Command<void, string> {
  async execute(downloadId: string): Promise<void> {
    await downloadManager.resumeDownload(downloadId);
    eventBus.publish(EVENT_TYPES.DOWNLOAD_RESUMED, { downloadId });
  }
}

export const resumeDownloadCommand = new ResumeDownloadCommand();
