// ============================================================
// DownloadManager.test.ts — Unit tests for Download Queue and Manager
// ============================================================

import { DownloadItemEntity } from '@/domain/package/models/entities/DownloadItemEntity';

jest.mock('@/database/repositories/DownloadRepository', () => ({
  downloadRepository: {
    getAll: jest.fn().mockResolvedValue([]),
    save: jest.fn().mockResolvedValue(true),
    deleteById: jest.fn().mockResolvedValue(true),
  },
}));

describe('Phase M5 — DownloadManager & Queue', () => {
  it('updates progress, speed, and ETA correctly on DownloadItemEntity', () => {
    const item = new DownloadItemEntity({
      id: 'd1',
      packageId: 'pkg-1',
      packageTitle: 'Physics Exam',
      url: 'http://test.pkg',
      status: 'downloading',
      bytesDownloaded: 0,
      totalBytes: 10000000,
      speedBps: 0,
      etaSeconds: 0,
      priority: 1,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    item.updateProgress(5000000, 10000000, 1000000); // 50% at 1 MB/s
    expect(item.progressPercentage).toBe(50);
    expect(item.etaSeconds).toBe(5);
  });

  it('pauses and resumes download task correctly', () => {
    const item = new DownloadItemEntity({
      id: 'd1',
      packageId: 'pkg-1',
      packageTitle: 'Physics Exam',
      url: 'http://test.pkg',
      status: 'downloading',
      bytesDownloaded: 500,
      totalBytes: 1000,
      speedBps: 100,
      etaSeconds: 5,
      priority: 1,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    item.pause();
    expect(item.status).toBe('paused');
    expect(item.speedBps).toBe(0);

    item.resume();
    expect(item.status).toBe('downloading');
  });
});
