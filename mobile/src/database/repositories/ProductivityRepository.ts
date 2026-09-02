// ============================================================
// ProductivityRepository — SQLite persistence for productivity stats and streaks
// ============================================================

import { BaseRepository } from './BaseRepository';
import { logger } from '@/utils/logger';
import type { ProductivityMetrics, WeeklyProductivity } from '@/types/workspace';

const log = logger.create('ProductivityRepository');

interface ProductivityRow {
  id: string;
  packages_opened: number;
  students_reviewed: number;
  total_time_seconds: number;
  last_active_date: string | null;
  streak_days: number;
  weekly_data_json: string | null;
}

const DEFAULT_WEEKLY: WeeklyProductivity[] = [
  { day: 'Mon', count: 12 },
  { day: 'Tue', count: 18 },
  { day: 'Wed', count: 24 },
  { day: 'Thu', count: 15 },
  { day: 'Fri', count: 30 },
  { day: 'Sat', count: 5 },
  { day: 'Sun', count: 0 },
];

export class ProductivityRepository extends BaseRepository {
  async getMetrics(): Promise<ProductivityMetrics> {
    const row = await this.queryFirst<ProductivityRow>(
      'SELECT * FROM productivity_metrics WHERE id = ?',
      ['singleton']
    );

    if (!row) {
      const defaultMetrics: ProductivityMetrics = {
        packagesOpened: 4,
        studentsReviewed: 68,
        totalTimeSeconds: 14400, // 4 hours
        lastActiveDate: new Date().toISOString().split('T')[0],
        streakDays: 5,
        weeklyData: DEFAULT_WEEKLY,
      };
      await this.saveMetrics(defaultMetrics);
      return defaultMetrics;
    }

    return {
      packagesOpened: row.packages_opened,
      studentsReviewed: row.students_reviewed,
      totalTimeSeconds: row.total_time_seconds,
      lastActiveDate: row.last_active_date ?? new Date().toISOString().split('T')[0],
      streakDays: row.streak_days,
      weeklyData: row.weekly_data_json ? JSON.parse(row.weekly_data_json) : DEFAULT_WEEKLY,
    };
  }

  async saveMetrics(metrics: ProductivityMetrics): Promise<void> {
    await this.execute(
      `INSERT OR REPLACE INTO productivity_metrics (
        id, packages_opened, students_reviewed, total_time_seconds,
        last_active_date, streak_days, weekly_data_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        'singleton',
        metrics.packagesOpened,
        metrics.studentsReviewed,
        metrics.totalTimeSeconds,
        metrics.lastActiveDate,
        metrics.streakDays,
        JSON.stringify(metrics.weeklyData),
      ]
    );
    log.info('Productivity metrics saved');
  }

  async incrementOpenedPackages(): Promise<void> {
    const metrics = await this.getMetrics();
    metrics.packagesOpened += 1;
    await this.saveMetrics(metrics);
  }

  async incrementReviewedStudents(): Promise<void> {
    const metrics = await this.getMetrics();
    metrics.studentsReviewed += 1;
    await this.saveMetrics(metrics);
  }

  async addTimeSpent(seconds: number): Promise<void> {
    const metrics = await this.getMetrics();
    metrics.totalTimeSeconds += seconds;
    await this.saveMetrics(metrics);
  }
}

export const productivityRepository = new ProductivityRepository();
