// ============================================================
// ResultFinalizationWorkflow — Orchestrates result validation & finalization
// ============================================================

import { finalizeResultCommand, FinalizeResultPayload } from '@/commands/FinalizeResultCommand';
import { resultFinalizationValidator } from '@/services/ResultFinalizationValidator';
import { useResultStore } from '@/store/resultStore';
import type { FinalizedResult, FinalizationValidationReport } from '@/types/workspace';
import { logger } from '@/utils/logger';

const log = logger.create('ResultFinalizationWorkflow');

export class ResultFinalizationWorkflow {
  async validatePrerequisites(studentId: string, packageId: string, resultId: string): Promise<FinalizationValidationReport> {
    return resultFinalizationValidator.validate(studentId, packageId, resultId);
  }

  async finalizeResult(payload: FinalizeResultPayload): Promise<FinalizedResult> {
    log.info('Finalization workflow started', { studentId: payload.studentId, resultId: payload.resultId });
    const result = await finalizeResultCommand.execute(payload);
    useResultStore.getState().setActiveResult(result);
    return result;
  }
}

export const resultFinalizationWorkflow = new ResultFinalizationWorkflow();
