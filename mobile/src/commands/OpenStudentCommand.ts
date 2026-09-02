// ============================================================
// OpenStudentCommand — Opens a student's workspace record
// ============================================================

import type { Command } from './Command';
import { router } from 'expo-router';
import { eventBus, EVENT_TYPES } from '@/events';
import { studentRepository } from '@/database/repositories/StudentRepository';
import { useStudentStore } from '@/store/studentStore';
import { activityRepository } from '@/database/repositories/ActivityRepository';
import * as Crypto from 'expo-crypto';

export class OpenStudentCommand implements Command<void, string> {
  async execute(studentId: string): Promise<void> {
    const student = await studentRepository.getById(studentId);
    if (student) {
      useStudentStore.getState().setActiveStudent(student);

      const activity = {
        id: await Crypto.randomUUID(),
        eventType: EVENT_TYPES.STUDENT_OPENED,
        title: `Opened Student ${student.name}`,
        description: `Roll: ${student.rollNumber} - Status: ${student.status}`,
        createdAt: Date.now(),
      };
      await activityRepository.addActivity(activity);
      eventBus.publish(EVENT_TYPES.STUDENT_OPENED, { studentId, name: student.name });
    }

    router.push(`/students/${studentId}` as any);
  }
}

export const openStudentCommand = new OpenStudentCommand();
