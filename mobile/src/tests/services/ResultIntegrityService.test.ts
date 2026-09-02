// ============================================================
// ResultIntegrityService.test.ts — Unit tests
// ============================================================

import { ResultIntegrityService } from '@/services/ResultIntegrityService';

describe('ResultIntegrityService', () => {
  let service: ResultIntegrityService;

  beforeEach(() => {
    service = new ResultIntegrityService();
  });

  it('generates canonical json string deterministically regardless of item order', () => {
    const input1 = {
      packageId: 'pkg-1',
      examId: 'exam-1',
      studentId: 'std-1',
      revision: 1,
      score: 40,
      percentage: 80,
      questionCount: 2,
      items: [
        { questionNumber: 2, originalValue: 'B', correctedValue: 'B', confidence: 0.9, bubbleState: 'filled' },
        { questionNumber: 1, originalValue: 'A', correctedValue: 'A', confidence: 0.9, bubbleState: 'filled' },
      ],
    };

    const input2 = {
      ...input1,
      items: [
        { questionNumber: 1, originalValue: 'A', correctedValue: 'A', confidence: 0.9, bubbleState: 'filled' },
        { questionNumber: 2, originalValue: 'B', correctedValue: 'B', confidence: 0.9, bubbleState: 'filled' },
      ],
    };

    const canonical1 = service.canonicalize(input1);
    const canonical2 = service.canonicalize(input2);

    expect(canonical1).toEqual(canonical2);
  });
});
