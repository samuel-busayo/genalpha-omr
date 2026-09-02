// ============================================================
// ResultFinalizationValidator.test.ts — Unit tests
// ============================================================

import { ResultFinalizationValidator } from '@/services/ResultFinalizationValidator';

jest.mock('@/database/repositories/PackageRepository', () => ({
  packageRepository: {
    getById: jest.fn().mockResolvedValue({ id: 'pkg-1', questionCount: 50 }),
  },
}));

jest.mock('@/database/repositories/StudentRepository', () => ({
  studentRepository: {
    getById: jest.fn().mockResolvedValue({ id: 'std-1', name: 'John Doe' }),
  },
}));

jest.mock('@/database/repositories/MarkingSessionRepository', () => ({
  markingSessionRepository: {
    getByStudentId: jest.fn().mockResolvedValue({ id: 'sess-1', state: 'completed' }),
  },
}));

jest.mock('@/database/repositories/VisionResultRepository', () => ({
  visionResultRepository: {
    getById: jest.fn().mockResolvedValue({
      id: 'res-1',
      questionCount: 50,
      answers: [{ questionNumber: 1, state: 'filled', confidence: 0.95, reviewState: 'accepted' }],
    }),
  },
}));

jest.mock('@/database/repositories/ScoreRepository', () => ({
  scoreRepository: {
    getByResultId: jest.fn().mockResolvedValue({ id: 'res-1', score: 45 }),
  },
}));

describe('ResultFinalizationValidator', () => {
  let validator: ResultFinalizationValidator;

  beforeEach(() => {
    validator = new ResultFinalizationValidator();
  });

  it('validates successfully when all prerequisites exist', async () => {
    const report = await validator.validate('std-1', 'pkg-1', 'res-1');
    expect(report.valid).toBe(true);
    expect(report.errors.length).toBe(0);
  });
});
