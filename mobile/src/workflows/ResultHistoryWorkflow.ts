// ============================================================
// ResultHistoryWorkflow — Querying, filtering & searching finalized result history
// ============================================================

import { resultVaultRepository } from '@/database/repositories/ResultVaultRepository';
import { useResultStore } from '@/store/resultStore';
import type { FinalizedResult, SyncStatus } from '@/types/workspace';
import { logger } from '@/utils/logger';

const log = logger.create('ResultHistoryWorkflow');

export class ResultHistoryWorkflow {
  async loadHistory(): Promise<void> {
    useResultStore.getState().setLoading(true);
    try {
      const history = await resultVaultRepository.getAllFinalizedResults();
      useResultStore.getState().setResultsHistory(history);
      log.info('Loaded finalized results history', { count: history.length });
    } finally {
      useResultStore.getState().setLoading(false);
    }
  }

  async filterHistory(status: SyncStatus | 'all', query: string): Promise<FinalizedResult[]> {
    let results = await resultVaultRepository.getAllFinalizedResults();

    if (status !== 'all') {
      results = results.filter((r) => r.syncState === status);
    }

    if (query.trim().length > 0) {
      const q = query.toLowerCase().trim();
      results = results.filter(
        (r) =>
          r.studentName.toLowerCase().includes(q) ||
          r.studentOmrId.toLowerCase().includes(q) ||
          r.admissionNumber.toLowerCase().includes(q) ||
          r.subject.toLowerCase().includes(q)
      );
    }

    return results;
  }

  async loadRevisions(finalizedResultId: string): Promise<void> {
    const revisions = await resultVaultRepository.getRevisionsForResult(finalizedResultId);
    useResultStore.getState().setRevisions(revisions);
  }
}

export const resultHistoryWorkflow = new ResultHistoryWorkflow();
