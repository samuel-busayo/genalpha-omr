// ============================================================
// QueueManager.test.ts — Unit tests for QueueManager sort, filter, search, stats
// ============================================================

import { QueueManager } from '@/services/QueueManager';
import type { EnrichedStudent } from '@/services/QueueManager';

jest.mock('@/database/repositories/StudentRepository', () => ({
  studentRepository: { getByPackageId: jest.fn().mockResolvedValue([]) },
}));
jest.mock('@/database/repositories/StudentFlagRepository', () => ({
  studentFlagRepository: { getFlagsForPackage: jest.fn().mockResolvedValue([]) },
}));
jest.mock('@/database/repositories/MarkingSessionRepository', () => ({
  markingSessionRepository: { getByPackageId: jest.fn().mockResolvedValue([]) },
}));
jest.mock('@/database/repositories/QueueStatisticsRepository', () => ({
  queueStatisticsRepository: { save: jest.fn() },
}));

const makeStudent = (overrides: Partial<EnrichedStudent> = {}): EnrichedStudent => ({
  id: 'std-1',
  packageId: 'pkg-1',
  name: 'Alice Adesanya',
  rollNumber: '001',
  omrId: 'OMR-001',
  admissionNumber: 'ADM/001',
  status: 'not_started',
  queueStatus: 'not_started',
  flags: [],
  sessionDurationSeconds: 0,
  ...overrides,
});

describe('QueueManager', () => {
  let manager: QueueManager;

  beforeEach(() => {
    manager = new QueueManager();
  });

  // ── Sort Tests ──────────────────────────────────────────────────────────────
  describe('sort()', () => {
    it('sorts alphabetically by default', () => {
      const students = [
        makeStudent({ id: 'b', name: 'Zara Obi' }),
        makeStudent({ id: 'a', name: 'Alice Adesanya' }),
      ];
      const sorted = manager.sort(students, 'alphabetical');
      expect(sorted[0].name).toBe('Alice Adesanya');
    });

    it('sorts by recently_opened (most recent first)', () => {
      const students = [
        makeStudent({ id: 'a', name: 'First', lastSessionAt: 1000 }),
        makeStudent({ id: 'b', name: 'Second', lastSessionAt: 9999 }),
      ];
      const sorted = manager.sort(students, 'recently_opened');
      expect(sorted[0].id).toBe('b');
    });
  });

  // ── Filter Tests ────────────────────────────────────────────────────────────
  describe('filter()', () => {
    it('returns all students for filter "all"', () => {
      const students = [
        makeStudent({ queueStatus: 'completed' }),
        makeStudent({ id: 'b', queueStatus: 'absent' }),
      ];
      expect(manager.filter(students, 'all')).toHaveLength(2);
    });

    it('filters to completed only', () => {
      const students = [
        makeStudent({ queueStatus: 'completed' }),
        makeStudent({ id: 'b', queueStatus: 'in_progress' }),
      ];
      const filtered = manager.filter(students, 'completed');
      expect(filtered).toHaveLength(1);
      expect(filtered[0].queueStatus).toBe('completed');
    });

    it('filters absent students', () => {
      const students = [
        makeStudent({ queueStatus: 'absent' }),
        makeStudent({ id: 'b', queueStatus: 'not_started' }),
      ];
      expect(manager.filter(students, 'absent')).toHaveLength(1);
    });
  });

  // ── Search Tests ────────────────────────────────────────────────────────────
  describe('search()', () => {
    it('returns all students for empty query', () => {
      const students = [makeStudent(), makeStudent({ id: 'b', name: 'Bob' })];
      expect(manager.search(students, '')).toHaveLength(2);
    });

    it('matches by student name (case-insensitive)', () => {
      const students = [
        makeStudent({ name: 'Alice Adesanya' }),
        makeStudent({ id: 'b', name: 'Bob Emeka' }),
      ];
      const res = manager.search(students, 'alice');
      expect(res).toHaveLength(1);
      expect(res[0].name).toBe('Alice Adesanya');
    });

    it('matches by OMR ID', () => {
      const students = [
        makeStudent({ omrId: 'OMR-9999' }),
        makeStudent({ id: 'b', omrId: 'OMR-0001' }),
      ];
      expect(manager.search(students, 'OMR-9999')).toHaveLength(1);
    });

    it('matches by admission number', () => {
      const students = [makeStudent({ admissionNumber: 'ADM/2025/007' })];
      expect(manager.search(students, '2025/007')).toHaveLength(1);
    });
  });

  // ── Statistics Tests ────────────────────────────────────────────────────────
  describe('computeStatistics()', () => {
    it('computes correct completion percentage', async () => {
      const students = [
        makeStudent({ queueStatus: 'completed' }),
        makeStudent({ id: 'b', queueStatus: 'not_started' }),
        makeStudent({ id: 'c', queueStatus: 'absent' }),
        makeStudent({ id: 'd', queueStatus: 'in_progress' }),
      ];
      const stats = await manager.computeStatistics('pkg-1', students);
      expect(stats.totalStudents).toBe(4);
      expect(stats.completed).toBe(1);
      expect(stats.completionPercent).toBeCloseTo(25);
    });

    it('computes absent and review counts', async () => {
      const students = [
        makeStudent({ queueStatus: 'absent' }),
        makeStudent({ id: 'b', queueStatus: 'requires_review' }),
      ];
      const stats = await manager.computeStatistics('pkg-1', students);
      expect(stats.absent).toBe(1);
      expect(stats.requiresReview).toBe(1);
    });
  });
});
