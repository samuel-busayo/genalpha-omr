// ============================================================
// ResultPayloadBuilder.test.ts — Unit tests
// ============================================================

import { ResultPayloadBuilder } from '@/services/ResultPayloadBuilder';

describe('ResultPayloadBuilder', () => {
  let builder: ResultPayloadBuilder;

  beforeEach(() => {
    builder = new ResultPayloadBuilder();
  });

  it('builds valid payload structure from domain entities', () => {
    const pkg: any = { id: 'pkg-1', title: 'Math Exam' };
    const student: any = { id: 'std-1', name: 'John' };
    const visionResult: any = { id: 'res-1' };
    const answers: any[] = [{ questionNumber: 1, detectedAnswer: 'A', confidence: 0.95, state: 'filled' }];
    const scoreRecord: any = { score: 1, maxScore: 1 };

    const payload = builder.buildPayload(
      pkg,
      student,
      visionResult,
      answers,
      scoreRecord,
      'ex-1',
      'Lead Marker',
      'dev-1',
      'hash123'
    );

    expect(payload.manifestHash).toBe('hash123');
    expect(payload.examId).toBe('pkg-1');
    expect(payload.sheets.length).toBe(1);
    expect(payload.sheets[0].studentId).toBe('std-1');
  });
});
