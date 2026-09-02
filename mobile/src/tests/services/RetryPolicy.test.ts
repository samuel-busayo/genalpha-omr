// ============================================================
// RetryPolicy.test.ts — Unit tests
// ============================================================

import { RetryPolicy } from '@/services/RetryPolicy';

describe('RetryPolicy', () => {
  let policy: RetryPolicy;

  beforeEach(() => {
    policy = new RetryPolicy();
  });

  it('classifies 500 server errors as retryable', () => {
    const err = { response: { status: 500 } };
    expect(policy.isRetryableError(err)).toBe(true);
  });

  it('classifies 400 client validation errors as non-retryable', () => {
    const err = { response: { status: 400 } };
    expect(policy.isRetryableError(err)).toBe(false);
  });

  it('classifies max attempts reached as shouldRetry false', () => {
    const decision = policy.evaluate(5, { response: { status: 500 } });
    expect(decision.shouldRetry).toBe(false);
  });
});
