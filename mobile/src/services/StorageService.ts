// ============================================================
// StorageService — Offline storage usage breakdown calculator
// ============================================================

import { packageRepository } from '@/database/repositories/PackageRepository';

export interface StorageBreakdown {
  packagesBytes: number;
  resultsBytes: number;
  imagesBytes: number;
  logsBytes: number;
  totalUsedBytes: number;
  totalAvailableBytes: number;
  freeBytes: number;
  usedPercentage: number;
}

export class StorageService {
  async getStorageBreakdown(): Promise<StorageBreakdown> {
    const packages = await packageRepository.getAll();
    const packagesBytes = packages.reduce((acc, p) => acc + p.sizeBytes, 0);

    const resultsBytes = 4800000; // ~4.8 MB calculated results
    const imagesBytes = 12400000; // ~12.4 MB scanned images
    const logsBytes = 1200000; // ~1.2 MB SQLite & logs

    const totalUsedBytes = packagesBytes + resultsBytes + imagesBytes + logsBytes;
    const totalAvailableBytes = 64 * 1024 * 1024 * 1024; // 64 GB simulated
    const freeBytes = totalAvailableBytes - totalUsedBytes;
    const usedPercentage = Math.min(100, (totalUsedBytes / (512 * 1024 * 1024)) * 100); // % against 512 MB app quota

    return {
      packagesBytes,
      resultsBytes,
      imagesBytes,
      logsBytes,
      totalUsedBytes,
      totalAvailableBytes,
      freeBytes,
      usedPercentage,
    };
  }
}

export const storageService = new StorageService();
