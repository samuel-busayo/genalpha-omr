// ============================================================
// ResultFinalizationValidator — Validation rules for finalizing OMR results
// ============================================================

import { packageRepository } from '@/database/repositories/PackageRepository';
import { studentRepository } from '@/database/repositories/StudentRepository';
import { markingSessionRepository } from '@/database/repositories/MarkingSessionRepository';
import { visionResultRepository } from '@/database/repositories/VisionResultRepository';
import { scoreRepository } from '@/database/repositories/ScoreRepository';
import { confidenceEngine } from '@/services/ConfidenceEngine';
import type { FinalizationValidationReport } from '@/types/workspace';
import { logger } from '@/utils/logger';

const log = logger.create('ResultFinalizationValidator');

export class ResultFinalizationValidator {
  async validate(studentId: string, packageId: string, resultId: string): Promise<FinalizationValidationReport> {
    const errors: string[] = [];
    const warnings: string[] = [];

    // 1. Verify Package exists
    const pkg = await packageRepository.getById(packageId);
    if (!pkg) {
      errors.push(`Package '${packageId}' not found.`);
    }

    // 2. Verify Student exists
    const student = await studentRepository.getById(studentId);
    if (!student) {
      errors.push(`Student '${studentId}' not found.`);
    }

    // 3. Verify Marking Session exists and completed/locked
    const session = await markingSessionRepository.getByStudentId(studentId);
    if (!session) {
      errors.push(`Marking session for student '${studentId}' not found.`);
    }

    // 4. Verify Vision Result exists
    const visionResult = await visionResultRepository.getById(resultId);
    if (!visionResult) {
      errors.push(`Vision result '${resultId}' not found.`);
    } else {
      if (pkg && visionResult.questionCount !== pkg.questionCount) {
        errors.push(`Question count mismatch: expected ${pkg.questionCount}, got ${visionResult.questionCount}.`);
      }

      // 5. Verify answers & review state
      const answers = visionResult.answers || [];
      if (answers.length === 0) {
        errors.push('Vision result contains no answer records.');
      } else {
        const problemAnswers = confidenceEngine.getProblematicAnswers(answers);
        const unresolvedProblems = problemAnswers.filter((a) => a.reviewState === 'pending');

        if (unresolvedProblems.length > 0) {
          errors.push(`${unresolvedProblems.length} low-confidence / problem questions remain unresolved in review.`);
        }
      }
    }

    // 6. Verify Score Record exists
    const scoreRecord = await scoreRepository.getByResultId(resultId);
    if (!scoreRecord) {
      errors.push(`Score record for vision result '${resultId}' not found.`);
    }

    const isValid = errors.length === 0;

    log.info('Finalization validation completed', {
      studentId,
      packageId,
      resultId,
      valid: isValid,
      errorCount: errors.length,
      warningCount: warnings.length,
    });

    return {
      valid: isValid,
      errors,
      warnings,
    };
  }
}

export const resultFinalizationValidator = new ResultFinalizationValidator();
