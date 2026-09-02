// ============================================================
// RetryDownloadCommand — Command to retry failed package download
// ============================================================

import type { Command } from './Command';
import { downloadManager } from '@/services/DownloadManager';

export class RetryDownloadCommand implements Command<void, string> {
  async execute(downloadId: string): Promise<void> {
    await downloadManager.resumeDownload(downloadId);
  }
}

export const retryDownloadCommand = new RetryDownloadCommand();
