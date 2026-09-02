// ============================================================
// BackgroundTaskManager — Background tasks manager
// ============================================================

import { logger } from '@/utils/logger';

const log = logger.create('BackgroundTaskManager');

export interface BackgroundJob {
  name: string;
  intervalMs: number;
  execute: () => Promise<void>;
}

class BackgroundTaskManager {
  private jobs = new Map<string, BackgroundJob>();
  private timers = new Map<string, any>(); // eslint-disable-line @typescript-eslint/no-explicit-any

  /**
   * Register a background task.
   */
  registerJob(job: BackgroundJob): void {
    if (this.jobs.has(job.name)) {
      this.unregisterJob(job.name);
    }
    this.jobs.set(job.name, job);
    log.info(`Registered background job: ${job.name}`);
  }

  /**
   * Start executing a registered task at its defined interval.
   */
  startJob(name: string): void {
    const job = this.jobs.get(name);
    if (!job) {
      log.warn(`Cannot start job "${name}" — not registered.`);
      return;
    }

    if (this.timers.has(name)) return;

    log.info(`Starting job: ${name}`);
    const executeJob = async () => {
      try {
        log.debug(`Running background job: ${name}`);
        await job.execute();
      } catch (err) {
        log.error(`Background job "${name}" execution failed`, err);
      }
    };

    // Run once immediately
    executeJob();

    const timer = setInterval(executeJob, job.intervalMs);
    this.timers.set(name, timer);
  }

  /**
   * Stop running a background task.
   */
  stopJob(name: string): void {
    const timer = this.timers.get(name);
    if (timer) {
      clearInterval(timer);
      this.timers.delete(name);
      log.info(`Stopped background job: ${name}`);
    }
  }

  /**
   * Unregister a task completely.
   */
  unregisterJob(name: string): void {
    this.stopJob(name);
    this.jobs.delete(name);
    log.info(`Unregistered background job: ${name}`);
  }

  /**
   * Register and start standard periodic background jobs (sync, storage calc, metrics).
   */
  async registerPeriodicJobs(): Promise<void> {
    log.info('Registering periodic background tasks');
  }

  /**
   * Stop all active tasks.
   */
  stopAll(): void {
    Array.from(this.timers.keys()).forEach((name) => this.stopJob(name));
  }
}

export const backgroundTaskManager = new BackgroundTaskManager();
export default backgroundTaskManager;
