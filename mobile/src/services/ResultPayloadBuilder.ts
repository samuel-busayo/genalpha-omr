// ============================================================
// ResultPayloadBuilder — Formats finalized result for backend API ingestion
// ============================================================

import type {
  FinalizedResultItem,
  FinalizedResultPayload,
  VisionResult,
  AnswerRecord,
  ScoreRecord,
  StudentRecord,
  PackageRecord,
} from '@/types/workspace';
import { logger } from '@/utils/logger';

const log = logger.create('ResultPayloadBuilder');

export class ResultPayloadBuilder {
  buildPayload(
    pkg: PackageRecord,
    student: StudentRecord,
    visionResult: VisionResult,
    answers: AnswerRecord[],
    scoreRecord: ScoreRecord,
    examinerId: string,
    markerName: string,
    deviceId: string,
    integrityHash: string
  ): FinalizedResultPayload {
    const sortedAnswers = [...answers].sort((a, b) => a.questionNumber - b.questionNumber);

    const items: FinalizedResultItem[] = sortedAnswers.map((ans) => ({
      questionNumber: ans.questionNumber,
      originalValue: ans.detectedAnswer,
      correctedValue: ans.correctedAnswer || (ans.reviewState === 'accepted' ? ans.detectedAnswer : null),
      confidence: ans.confidence,
      bubbleState: ans.state,
    }));

    return {
      manifestHash: integrityHash,
      examId: pkg.id, // Exam / Package identity reference
      markerName: markerName || 'Examiner',
      deviceId: deviceId || 'mobile-device',
      signature: integrityHash,
      sheets: [
        {
          studentId: student.id,
          items,
        },
      ],
    };
  }

  /**
   * Build FormData for multipart request sending to POST /api/v1/results/packages/ingest
   */
  buildFormData(payload: FinalizedResultPayload): FormData {
    const formData = new FormData();

    const metadataString = JSON.stringify({
      manifest_hash: payload.manifestHash,
      exam_id: payload.examId,
      marker_name: payload.markerName,
      device_id: payload.deviceId,
      signature: payload.signature,
      sheets: payload.sheets.map((sheet) => ({
        student_id: sheet.studentId,
        items: sheet.items.map((item) => ({
          question_number: item.questionNumber,
          original_value: item.originalValue,
          corrected_value: item.correctedValue,
          confidence: item.confidence,
          bubble_state: item.bubbleState,
        })),
      })),
    });

    formData.append('metadata', metadataString);

    // Dummy package binary file representing the canonical bundle payload
    const packageBlob = {
      uri: 'data:application/json;base64,' + btoa(metadataString),
      name: `result-${payload.sheets[0]?.studentId || 'bundle'}.json`,
      type: 'application/json',
    };

    // Attach package file field as expected by Axum Multipart
    formData.append('package', packageBlob as any); // eslint-disable-line @typescript-eslint/no-explicit-any

    log.debug('Result payload FormData built', { examId: payload.examId, hash: payload.manifestHash });
    return formData;
  }
}

export const resultPayloadBuilder = new ResultPayloadBuilder();
