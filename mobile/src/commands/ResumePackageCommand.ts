// ============================================================
// ResumePackageCommand — Resumes work on the highest priority unfinished package
// ============================================================

import type { Command } from './Command';
import { router } from 'expo-router';
import { eventBus, EVENT_TYPES } from '@/events';
import { useWorkspaceStore } from '@/store/workspaceStore';
import { activityRepository } from '@/database/repositories/ActivityRepository';
import * as Crypto from 'expo-crypto';

export class ResumePackageCommand implements Command<void, void> {
  async execute(): Promise<void> {
    const resume = useWorkspaceStore.getState().resumeState;
    if (!resume) {
      router.push('/packages' as any);
      return;
    }

    const activity = {
      id: await Crypto.randomUUID(),
      eventType: EVENT_TYPES.WORKSPACE_RESUMED,
      title: `Resumed ${resume.packageRecord.title}`,
      description: `Resumed marking at student ${resume.lastStudent.name}`,
      createdAt: Date.now(),
    };
    await activityRepository.addActivity(activity);
    eventBus.publish(EVENT_TYPES.WORKSPACE_RESUMED, {
      packageId: resume.packageRecord.id,
      studentId: resume.lastStudent.id,
    });

    router.push(`/students/${resume.lastStudent.id}` as any);
  }
}

export const resumePackageCommand = new ResumePackageCommand();
