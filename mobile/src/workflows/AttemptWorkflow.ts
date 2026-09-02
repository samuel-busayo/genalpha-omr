// ============================================================
// AttemptWorkflow — Multi-attempt evaluation and comparison
// ============================================================

import { scanAttemptRepository } from '@/database/repositories/ScanAttemptRepository';
import type { ScanAttempt } from '@/types/workspace';

export class AttemptWorkflow {
  async getSessionAttempts(scanSessionId: string): Promise<ScanAttempt[]> {
    return scanAttemptRepository.getAttemptsForSession(scanSessionId);
  }

  selectBestAttempt(attempts: ScanAttempt[]): ScanAttempt | null {
    if (attempts.length === 0) return null;
    return [...attempts].sort((a, b) => {
      const scoreA = a.perspectiveScore * 0.4 + a.blurScore * 0.4 + a.brightness * 0.2;
      const scoreB = b.perspectiveScore * 0.4 + b.blurScore * 0.4 + b.brightness * 0.2;
      return scoreB - scoreA;
    })[0];
  }
}

export const attemptWorkflow = new AttemptWorkflow();
