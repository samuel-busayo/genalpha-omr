// ============================================================
// SyncQueueEngine.test.ts — Unit tests
// ============================================================

import { SyncQueueEngine } from '@/services/SyncQueueEngine';
import type { FinalizedResult } from '@/types/workspace';

describe('SyncQueueEngine', () => {
  let engine: SyncQueueEngine;

  beforeEach(() => {
    engine = new SyncQueueEngine();
  });

  it('generates deterministic idempotency key string', () => {
    const result: Partial<FinalizedResult> = {
      schoolTenantId: 'tenant-100',
      examId: 'exam-200',
      studentId: 'std-300',
      revision: 2,
      deviceId: 'device-400',
    };

    const key = engine.generateIdempotencyKey(result as FinalizedResult);
    expect(key).toBe('tenant-100:exam-200:std-300:r2:device-400');
  });
});
