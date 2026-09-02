// ============================================================
// FlagStudentCommand — Add a flag to a student record
// ============================================================

import type { Command } from './Command';
import { studentFlagRepository } from '@/database/repositories/StudentFlagRepository';
import { sessionHistoryService } from '@/services/SessionHistoryService';
import { eventBus, EVENT_TYPES } from '@/events';
import type { StudentFlagRecord, StudentFlag } from '@/types/workspace';

export interface FlagStudentPayload {
  studentId: string;
  packageId: string;
  flag: StudentFlag;
  notes?: string;
}

export class FlagStudentCommand implements Command<StudentFlagRecord, FlagStudentPayload> {
  async execute(payload: FlagStudentPayload): Promise<StudentFlagRecord> {
    const record = await studentFlagRepository.addFlag(
      payload.studentId,
      payload.packageId,
      payload.flag,
      payload.notes
    );

    await sessionHistoryService.recordStudentAction(
      payload.studentId,
      payload.packageId,
      'student_flagged',
      `Student flagged as: ${payload.flag}`,
      undefined,
      { flag: payload.flag, notes: payload.notes }
    );

    eventBus.publish(EVENT_TYPES.STUDENT_FLAGGED, {
      studentId: payload.studentId,
      flag: payload.flag,
    });

    return record;
  }
}

export const flagStudentCommand = new FlagStudentCommand();
