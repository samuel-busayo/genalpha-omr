// ============================================================
// DownloadPackageCommand — Command to trigger package download
// ============================================================

import type { Command } from './Command';
import { packageDownloadService } from '@/services/PackageDownloadService';

export interface DownloadPackagePayload {
  packageId: string;
  title: string;
  url: string;
}

export class DownloadPackageCommand implements Command<string, DownloadPackagePayload> {
  async execute(payload: DownloadPackagePayload): Promise<string> {
    return packageDownloadService.initiatePackageDownload(payload.packageId, payload.title, payload.url);
  }
}

export const downloadPackageCommand = new DownloadPackageCommand();
