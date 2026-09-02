// ============================================================
// Workflows.test.ts — Unit tests for Phase M4 Workflow Orchestration Layer
// ============================================================

import { authenticationWorkflow } from '@/workflows/AuthenticationWorkflow';
import { packageWorkflow } from '@/workflows/PackageWorkflow';
import { studentWorkflow } from '@/workflows/StudentWorkflow';
import type { PackageRecord, StudentRecord } from '@/types/workspace';

// Mocks
jest.mock('expo-crypto', () => ({
  randomUUID: jest.fn().mockResolvedValue('mock-uuid'),
}));
jest.mock('@/services/SessionService', () => ({
  sessionService: { restore: jest.fn().mockResolvedValue({ id: 'user-1' }) },
}));
jest.mock('@/services/DeviceService', () => ({
  deviceService: { getOrCreateIdentity: jest.fn().mockResolvedValue({ uuid: 'test-uuid' }) },
}));
jest.mock('@/services/ConnectivityService', () => ({
  connectivityService: { startMonitoring: jest.fn() },
}));
jest.mock('@/services/BackgroundTaskManager', () => ({
  backgroundTaskManager: { registerPeriodicJobs: jest.fn().mockResolvedValue(true) },
}));
jest.mock('@/services/PackageService', () => ({
  packageService: { initializeSeedDataIfNeeded: jest.fn().mockResolvedValue(true) },
}));
jest.mock('@/services/ProductivityService', () => ({
  productivityService: { loadProductivityMetrics: jest.fn().mockResolvedValue({}) },
}));
jest.mock('@/database/repositories/ActivityRepository', () => ({
  activityRepository: { addActivity: jest.fn().mockResolvedValue(true), getRecent: jest.fn().mockResolvedValue([]) },
}));

describe('Phase M4 — Workflow Orchestration Layer', () => {
  describe('AuthenticationWorkflow', () => {
    it('executes full post-login sequence cleanly', async () => {
      const success = await authenticationWorkflow.executePostLoginSequence();
      expect(success).toBe(true);
    });
  });

  describe('PackageWorkflow', () => {
    const mockPackages: PackageRecord[] = [
      {
        id: 'pkg-1',
        title: 'Mathematics Final',
        subject: 'Mathematics',
        className: 'Grade 10',
        session: '2025/2026',
        term: 'Term 2',
        teacherName: 'Dr. Okafor',
        questionCount: 50,
        optionMode: 'A-D',
        downloadDate: 1000,
        sizeBytes: 1000,
        completionPercent: 50,
        isFavorite: true,
        isRecent: false,
        status: 'in_progress',
      },
      {
        id: 'pkg-2',
        title: 'Physics Quiz',
        subject: 'Physics',
        className: 'Grade 11',
        session: '2025/2026',
        term: 'Term 2',
        teacherName: 'Prof. Vance',
        questionCount: 40,
        optionMode: 'A-D',
        downloadDate: 2000,
        sizeBytes: 2000,
        completionPercent: 100,
        isFavorite: false,
        isRecent: true,
        status: 'completed',
      },
    ];

    it('filters packages by search query correctly', () => {
      const result = packageWorkflow.getFilteredAndSortedPackages(mockPackages, 'Math', {}, 'recently_opened');
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('pkg-1');
    });

    it('filters packages by favorites correctly', () => {
      const result = packageWorkflow.getFilteredAndSortedPackages(mockPackages, '', { favoritesOnly: true }, 'recently_opened');
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('pkg-1');
    });

    it('sorts packages by completion percentage', () => {
      const result = packageWorkflow.getFilteredAndSortedPackages(mockPackages, '', {}, 'completion');
      expect(result[0].id).toBe('pkg-2'); // 100% first
    });
  });

  describe('StudentWorkflow', () => {
    const mockStudents: StudentRecord[] = [
      { id: 's1', packageId: 'pkg-1', name: 'Abebe Bikila', rollNumber: '001', omrId: 'OMR-1', admissionNumber: 'ADM1', status: 'completed' },
      { id: 's2', packageId: 'pkg-1', name: 'Chioma Adebayo', rollNumber: '002', omrId: 'OMR-2', admissionNumber: 'ADM2', status: 'in_progress' },
    ];

    it('filters students by search query', () => {
      const result = studentWorkflow.getFilteredStudents(mockStudents, 'Chioma', 'all');
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('s2');
    });

    it('filters students by status filter', () => {
      const result = studentWorkflow.getFilteredStudents(mockStudents, '', 'completed');
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('s1');
    });
  });
});
