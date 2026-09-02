// ============================================================
// FinalizeResultCommand — Validate, hash, vault, and finalize an OMR result
// ============================================================

import type { Command } from './Command';
import { resultFinalizationValidator } from '@/services/ResultFinalizationValidator';
import { resultIntegrityService } from '@/services/ResultIntegrityService';
import { resultPayloadBuilder } from '@/services/ResultPayloadBuilder';
import { resultVaultRepository } from '@/database/repositories/ResultVaultRepository';
import { syncQueueEngine } from '@/services/SyncQueueEngine';
import { studentRepository } from '@/database/repositories/StudentRepository';
import { packageRepository } from '@/database/repositories/PackageRepository';
import { visionResultRepository } from '@/database/repositories/VisionResultRepository';
import { scoreRepository } from '@/database/repositories/ScoreRepository';
import { markingSessionRepository } from '@/database/repositories/MarkingSessionRepository';
import { eventBus, EVENT_TYPES } from '@/events';
import { logger } from '@/utils/logger';
import type { FinalizedResult } from '@/types/workspace';
import * as Crypto from 'expo-crypto';

const log = logger.create('FinalizeResultCommand');

export interface FinalizeResultPayload {
  studentId: string;
  packageId: string;
  resultId: string;
  examinerId: string;
  markerName: string;
  deviceId: string;
}

export class FinalizeResultCommand implements Command<FinalizedResult, FinalizeResultPayload> {
  async execute(payload: FinalizeResultPayload): Promise<FinalizedResult> {
    // 1. Validate finalization prerequisites
    const validation = await resultFinalizationValidator.validate(
      payload.studentId,
      payload.packageId,
      payload.resultId
    );

    if (!validation.valid) {
      throw new Error(`Finalization failed validation: ${validation.errors.join('; ')}`);
    }

    // 2. Fetch prerequisite entities
    const [student, pkg, visionResult, answers, scoreRecord, session] = await Promise.all([
      studentRepository.getById(payload.studentId),
      packageRepository.getById(payload.packageId),
      visionResultRepository.getById(payload.resultId),
      visionResultRepository.getAnswersForResult(payload.resultId),
      scoreRepository.getByResultId(payload.resultId),
      markingSessionRepository.getByStudentId(payload.studentId),
    ]);

    if (!student || !pkg || !visionResult || !scoreRecord) {
      throw new Error('Prerequisite entities missing for finalization.');
    }

    const existingFinalized = await resultVaultRepository.getFinalizedResultByStudent(payload.studentId);
    const revision = existingFinalized ? existingFinalized.revision + 1 : 1;

    // 3. Compute integrity hash
    const integrityHash = await resultIntegrityService.computeHash({
      packageId: payload.packageId,
      examId: pkg.id,
      studentId: payload.studentId,
      revision,
      score: scoreRecord.score,
      percentage: scoreRecord.percentage,
      questionCount: visionResult.questionCount,
      items: answers.map((a) => ({
        questionNumber: a.questionNumber,
        originalValue: a.detectedAnswer,
        correctedValue: a.correctedAnswer || (a.reviewState === 'accepted' ? a.detectedAnswer : null),
        confidence: a.confidence,
        bubbleState: a.state,
      })),
    });

    // 4. Build API payload
    const resultPayload = resultPayloadBuilder.buildPayload(
      pkg,
      student,
      visionResult,
      answers,
      scoreRecord,
      payload.examinerId,
      payload.markerName,
      payload.deviceId,
      integrityHash
    );

    const now = Date.now();
    const id = existingFinalized?.id || (await Crypto.randomUUID());

    const finalizedResult: FinalizedResult = {
      id,
      resultId: payload.resultId,
      packageId: payload.packageId,
      packageVersion: 1,
      examId: pkg.id,
      studentId: payload.studentId,
      studentOmrId: student.omrId,
      studentName: student.name,
      admissionNumber: student.admissionNumber,
      subject: pkg.subject,
      className: pkg.className,
      examinerId: payload.examinerId,
      markerName: payload.markerName,
      deviceId: payload.deviceId,
      markingSessionId: session?.id,
      visionProvider: visionResult.provider,
      recognitionTimestamp: visionResult.analysisCompletedAt,
      reviewTimestamp: now,
      finalizedAt: now,
      questionCount: visionResult.questionCount,
      optionMode: pkg.optionMode || 'A-D',
      score: scoreRecord.score,
      percentage: scoreRecord.percentage,
      correctCount: scoreRecord.correct,
      wrongCount: scoreRecord.wrong,
      unansweredCount: scoreRecord.totalQuestions - scoreRecord.answered,
      voidCount: scoreRecord.voided,
      revision,
      integrityHash,
      syncState: 'finalized',
      payload: resultPayload,
    };

    // 5. Save to Vault
    await resultVaultRepository.saveFinalizedResult(finalizedResult);

    // Record revision audit entry if revision > 1
    if (revision > 1 && existingFinalized) {
      await resultVaultRepository.saveRevision({
        id: await Crypto.randomUUID(),
        finalizedResultId: id,
        revision,
        previousHash: existingFinalized.integrityHash,
        newHash: integrityHash,
        changedBy: payload.examinerId,
        reason: 'Examiner post-review modification',
        changes: { previousScore: existingFinalized.score, newScore: scoreRecord.score },
        createdAt: now,
      });
    }

    // 6. Auto-enqueue for sync
    await syncQueueEngine.enqueueResult(finalizedResult);

    // 7. Update student & session status
    await studentRepository.updateStatus(payload.studentId, 'completed', scoreRecord.score, scoreRecord.maxScore);

    eventBus.publish(EVENT_TYPES.RESULT_FINALIZED, { resultId: id, studentId: payload.studentId, revision });
    log.info('Result successfully finalized', { id, studentId: payload.studentId, revision, integrityHash });

    return finalizedResult;
  }
}

export const finalizeResultCommand = new FinalizeResultCommand();
