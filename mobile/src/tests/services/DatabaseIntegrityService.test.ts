// ============================================================
// DatabaseIntegrityService.test.ts — Unit tests
// ============================================================

import { DatabaseIntegrityService } from '@/services/DatabaseIntegrityService';

jest.mock('@/database/client', () => ({
  getDatabase: jest.fn().mockReturnValue({
    getFirstAsync: jest.fn().mockImplementation((query: string) => {
      if (query.includes('PRAGMA quick_check')) {
        return Promise.resolve({ quick_check: 'ok' });
      }
      return Promise.resolve({ count: 5 });
    }),
  }),
}));

describe('DatabaseIntegrityService', () => {
  let service: DatabaseIntegrityService;

  beforeEach(() => {
    service = new DatabaseIntegrityService();
  });

  it('runs integrity check and returns healthy status report', async () => {
    const report = await service.runIntegrityCheck();
    expect(report.isHealthy).toBe(true);
    expect(report.quickCheckResult).toBe('ok');
    expect(report.tableCounts.finalizedResults).toBe(5);
  });
});
