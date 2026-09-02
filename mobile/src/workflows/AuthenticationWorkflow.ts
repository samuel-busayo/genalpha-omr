// ============================================================
// AuthenticationWorkflow — Orchestrates post-login restoration and startup sequence
// ============================================================

import { sessionService } from '@/services/SessionService';
import { deviceService } from '@/services/DeviceService';
import { connectivityService } from '@/services/ConnectivityService';
import { backgroundTaskManager } from '@/services/BackgroundTaskManager';
import { packageService } from '@/services/PackageService';
import { productivityService } from '@/services/ProductivityService';
import { activityRepository } from '@/database/repositories/ActivityRepository';
import { useWorkspaceStore } from '@/store/workspaceStore';
import { logger } from '@/utils/logger';
import * as Crypto from 'expo-crypto';

const log = logger.create('AuthenticationWorkflow');

export class AuthenticationWorkflow {
  /**
   * Post Login Sequence:
   * Restore Session → Restore Theme → Restore Settings → Restore Device →
   * Check Connectivity → Init Background Services → Init Event Bus → Load Dashboard → Animate Dashboard
   */
  async executePostLoginSequence(): Promise<boolean> {
    log.info('Starting Post-Login Workflow Sequence...');

    try {
      // 1. Restore Session
      await sessionService.restore();

      // 2. Restore Device Identity
      await deviceService.getOrCreateIdentity();

      // 3. Check Connectivity
      connectivityService.startMonitoring();

      // 4. Initialize Background Execution Jobs
      await backgroundTaskManager.registerPeriodicJobs();

      // 5. Seed / Load Packages Data
      await packageService.initializeSeedDataIfNeeded();

      // 6. Load Productivity Analytics
      await productivityService.loadProductivityMetrics();

      // 7. Log Recent Activity Event
      await activityRepository.addActivity({
        id: await Crypto.randomUUID(),
        eventType: 'auth:login',
        title: 'Examiner Logged In',
        description: 'Successfully authenticated to GenAlpha OMR Platform',
        createdAt: Date.now(),
      });

      // 8. Mark Dashboard as Animated / Ready
      useWorkspaceStore.getState().setIsDashboardAnimated(true);

      log.info('Post-Login Workflow Sequence completed successfully!');
      return true;
    } catch (err) {
      log.error('Post-Login Workflow Sequence encountered error', err);
      return false;
    }
  }
}

export const authenticationWorkflow = new AuthenticationWorkflow();
