// ============================================================
// SessionValidator — Guards for session state transitions and business rules
// ============================================================

import { markingSessionRepository } from '@/database/repositories/MarkingSessionRepository';
import { packageRepository } from '@/database/repositories/PackageRepository';
import { studentRepository } from '@/database/repositories/StudentRepository';
import { logger } from '@/utils/logger';

const log = logger.create('SessionValidator');

export type ValidationResult = { valid: true } | { valid: false; reason: string };

export class SessionValidator {
  async canStartSession(studentId: string, packageId: string): Promise<ValidationResult> {
    // Check package exists
    const pkg = await packageRepository.getById(packageId);
    if (!pkg) return { valid: false, reason: 'Package not found in offline repository.' };

    // Check student exists
    const student = await studentRepository.getById(studentId);
    if (!student) return { valid: false, reason: 'Student record not found.' };

    // Check for existing active session
    const existing = await markingSessionRepository.getByStudentId(studentId);
    if (existing && (existing.state === 'in_progress' || existing.state === 'opened')) {
      return { valid: false, reason: 'An active session already exists for this student.' };
    }

    // Check for locked completed session
    if (existing && existing.isLocked) {
      return { valid: false, reason: 'This student session is locked and cannot be restarted.' };
    }

    log.debug('Session validation passed', { studentId, packageId });
    return { valid: true };
  }

  canTransitionState(
    currentState: string,
    targetState: string
  ): ValidationResult {
    const allowedTransitions: Record<string, string[]> = {
      waiting:        ['ready', 'cancelled'],
      ready:          ['opened', 'cancelled'],
      opened:         ['in_progress', 'cancelled'],
      in_progress:    ['paused', 'review_pending', 'completed'],
      paused:         ['in_progress', 'cancelled'],
      review_pending: ['completed', 'in_progress'],
      completed:      ['locked'],
      locked:         [],
      cancelled:      [],
    };

    const allowed = allowedTransitions[currentState] ?? [];
    if (!allowed.includes(targetState)) {
      return {
        valid: false,
        reason: `Cannot transition from '${currentState}' to '${targetState}'.`,
      };
    }
    return { valid: true };
  }
}

export const sessionValidator = new SessionValidator();
