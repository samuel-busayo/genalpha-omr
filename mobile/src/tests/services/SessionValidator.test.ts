// ============================================================
// SessionValidator.test.ts — Unit tests for SessionValidator
// ============================================================

import { SessionValidator } from '@/services/SessionValidator';

jest.mock('@/database/repositories/MarkingSessionRepository', () => ({
  markingSessionRepository: { getByStudentId: jest.fn().mockResolvedValue(null) },
}));
jest.mock('@/database/repositories/PackageRepository', () => ({
  packageRepository: { getById: jest.fn().mockResolvedValue({ id: 'pkg-1', title: 'Test Package' }) },
}));
jest.mock('@/database/repositories/StudentRepository', () => ({
  studentRepository: { getById: jest.fn().mockResolvedValue({ id: 'std-1', name: 'Alice' }) },
}));

describe('SessionValidator', () => {
  let validator: SessionValidator;

  beforeEach(() => {
    validator = new SessionValidator();
    jest.clearAllMocks();
  });

  describe('canStartSession()', () => {
    it('passes validation when no existing session', async () => {
      const result = await validator.canStartSession('std-1', 'pkg-1');
      expect(result.valid).toBe(true);
    });

    it('fails when package not found', async () => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { packageRepository } = require('@/database/repositories/PackageRepository');
      packageRepository.getById.mockResolvedValueOnce(null);
      const result = await validator.canStartSession('std-1', 'pkg-999');
      expect(result.valid).toBe(false);
    });

    it('fails when student not found', async () => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { studentRepository } = require('@/database/repositories/StudentRepository');
      studentRepository.getById.mockResolvedValueOnce(null);
      const result = await validator.canStartSession('std-999', 'pkg-1');
      expect(result.valid).toBe(false);
    });

    it('fails when student already has an active session', async () => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { markingSessionRepository } = require('@/database/repositories/MarkingSessionRepository');
      markingSessionRepository.getByStudentId.mockResolvedValueOnce({
        id: 'sess-1', state: 'in_progress', isLocked: false,
      });
      const result = await validator.canStartSession('std-1', 'pkg-1');
      expect(result.valid).toBe(false);
    });

    it('fails when session is locked', async () => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { markingSessionRepository } = require('@/database/repositories/MarkingSessionRepository');
      markingSessionRepository.getByStudentId.mockResolvedValueOnce({
        id: 'sess-1', state: 'locked', isLocked: true,
      });
      const result = await validator.canStartSession('std-1', 'pkg-1');
      expect(result.valid).toBe(false);
    });
  });

  describe('canTransitionState()', () => {
    it('allows in_progress → paused', () => {
      expect(validator.canTransitionState('in_progress', 'paused').valid).toBe(true);
    });

    it('allows paused → in_progress (resume)', () => {
      expect(validator.canTransitionState('paused', 'in_progress').valid).toBe(true);
    });

    it('allows in_progress → completed', () => {
      expect(validator.canTransitionState('in_progress', 'completed').valid).toBe(true);
    });

    it('allows completed → locked', () => {
      expect(validator.canTransitionState('completed', 'locked').valid).toBe(true);
    });

    it('denies locked → any state', () => {
      expect(validator.canTransitionState('locked', 'in_progress').valid).toBe(false);
      expect(validator.canTransitionState('locked', 'completed').valid).toBe(false);
    });

    it('denies completed → in_progress (regression guard)', () => {
      expect(validator.canTransitionState('completed', 'in_progress').valid).toBe(false);
    });
  });
});
