// ============================================================
// StorageWorkflow — Orchestrates storage monitor, log export, and disk cleanup
// ============================================================

import { storageManager } from '@/services/StorageManager';
import { storageService, StorageBreakdown } from '@/services/StorageService';

export class StorageWorkflow {
  async getStorageDetails(): Promise<StorageBreakdown> {
    return storageService.getStorageBreakdown();
  }

  async cleanCache(): Promise<number> {
    return storageManager.performCacheCleanup();
  }
}

export const storageWorkflow = new StorageWorkflow();
