// ============================================================
// RetryPolicy — Exponential backoff & retry classification
// ============================================================

import { logger } from '@/utils/logger';

const log = logger.create('RetryPolicy');

export interface RetryDecision {
  shouldRetry: boolean;
  nextRetryAt?: number;
  delayMs?: number;
  reason: string;
}

export class RetryPolicy {
  private readonly maxAttempts = 5;
  private readonly baseDelayMs = 2000;  // 2s base
  private readonly maxDelayMs = 300000; // 5 min cap

  /**
   * Determine if an error is retryable based on HTTP status / error message.
   */
  isRetryableError(error: any): boolean { // eslint-disable-line @typescript-eslint/no-explicit-any
    if (!error) return false;

    // Network timeout / net connection errors
    if (error.code === 'ECONNABORTED' || error.message?.includes('Network Error') || error.message?.includes('timeout')) {
      return true;
    }

    const status = error.response?.status;
    if (status) {
      // 5xx Server Errors & 429 Too Many Requests are retryable
      if (status >= 500 || status === 429) {
        return true;
      }
      // 4xx Client Errors (400, 401, 403, 404, 409) are non-retryable permanent errors
      if (status >= 400 && status < 500) {
        return false;
      }
    }

    return true; // Default to retry for unknown network glitches
  }

  /**
   * Evaluate next retry decision given attempt count & error.
   */
  evaluate(attemptCount: number, error: any): RetryDecision { // eslint-disable-line @typescript-eslint/no-explicit-any
    if (attemptCount >= this.maxAttempts) {
      log.warn(`Max retry attempts (${this.maxAttempts}) reached.`);
      return {
        shouldRetry: false,
        reason: `Max retry limit (${this.maxAttempts}) reached.`,
      };
    }

    if (!this.isRetryableError(error)) {
      log.warn('Non-retryable error encountered', { error: error.message });
      return {
        shouldRetry: false,
        reason: error.response?.data?.message || error.message || 'Non-retryable error.',
      };
    }

    // Exponential backoff calculation: min(maxDelay, base * 2^attempt) + jitter
    const expDelay = Math.min(this.maxDelayMs, this.baseDelayMs * Math.pow(2, attemptCount));
    const jitter = Math.floor(Math.random() * 1000);
    const delayMs = expDelay + jitter;
    const nextRetryAt = Date.now() + delayMs;

    log.info('Retry scheduled', { attemptCount: attemptCount + 1, delayMs, nextRetryAt });

    return {
      shouldRetry: true,
      delayMs,
      nextRetryAt,
      reason: `Scheduled retry in ${Math.round(delayMs / 1000)}s`,
    };
  }
}

export const retryPolicy = new RetryPolicy();
