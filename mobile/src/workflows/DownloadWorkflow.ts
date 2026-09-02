// ============================================================
// DownloadWorkflow — Orchestrates package download requests and queue handling
// ============================================================

import { packageDownloadService } from '@/services/PackageDownloadService';
import { downloadManager } from '@/services/DownloadManager';
import { useDownloadStore } from '@/store/downloadStore';

export class DownloadWorkflow {
  async startPackageDownload(packageId: string, title: string, url: string): Promise<string> {
    return packageDownloadService.initiatePackageDownload(packageId, title, url);
  }

  async pauseDownload(downloadId: string): Promise<void> {
    await downloadManager.pauseDownload(downloadId);
  }

  async resumeDownload(downloadId: string): Promise<void> {
    await downloadManager.resumeDownload(downloadId);
  }

  async cancelDownload(downloadId: string): Promise<void> {
    await downloadManager.cancelDownload(downloadId);
  }

  getDownloadQueue() {
    return useDownloadStore.getState().queue;
  }
}

export const downloadWorkflow = new DownloadWorkflow();
