// ============================================================
// MockVisionProvider.test.ts — Unit tests for MockVisionProvider
// ============================================================

import { MockVisionProvider } from '@/domain/vision/MockVisionProvider';

describe('MockVisionProvider', () => {
  let provider: MockVisionProvider;

  beforeEach(() => {
    provider = new MockVisionProvider();
  });

  it('reports available as true', () => {
    expect(provider.isAvailable()).toBe(true);
  });

  it('generates expected number of answer records', async () => {
    const result = await provider.analyze({
      imagePath: 'file://test.jpg',
      studentId: 'std-1',
      packageId: 'pkg-1',
      scanSessionId: 'scan-1',
      questionCount: 50,
    });

    expect(result.provider).toBe('mock');
    expect(result.questionCount).toBe(50);
    expect(result.answers?.length).toBe(50);
    expect(result.overallConfidence).toBeGreaterThan(0);
  });
});
