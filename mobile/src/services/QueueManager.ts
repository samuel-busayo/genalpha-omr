// ============================================================
// QueueManager — Load, sort, filter, search, and track the student queue
// ============================================================

import { studentRepository } from '@/database/repositories/StudentRepository';
import { studentFlagRepository } from '@/database/repositories/StudentFlagRepository';
import { markingSessionRepository } from '@/database/repositories/MarkingSessionRepository';
import { queueStatisticsRepository } from '@/database/repositories/QueueStatisticsRepository';
import type {
  StudentRecord,
  StudentFlagRecord,
  QueueStatistics,
  QueueSortOption,
  QueueFilterOption,
  StudentQueueStatus,
} from '@/types/workspace';

export interface EnrichedStudent extends StudentRecord {
  queueStatus: StudentQueueStatus;
  flags: StudentFlagRecord[];
  sessionDurationSeconds: number;
  lastSessionAt?: number;
}

export class QueueManager {
  // ── Load & Enrich ──────────────────────────────────────────────────────────
  async loadQueue(packageId: string): Promise<EnrichedStudent[]> {
    const [students, flags, sessions] = await Promise.all([
      studentRepository.getByPackageId(packageId),
      studentFlagRepository.getFlagsForPackage(packageId),
      markingSessionRepository.getByPackageId(packageId),
    ]);

    const flagMap = new Map<string, StudentFlagRecord[]>();
    for (const f of flags) {
      let list = flagMap.get(f.studentId);
      if (!list) {
        list = [];
        flagMap.set(f.studentId, list);
      }
      list.push(f);
    }

    const sessionMap = new Map<string, { duration: number; lastAt: number; state: string }>();
    for (const s of sessions) {
      sessionMap.set(s.studentId, {
        duration: s.durationSeconds,
        lastAt: s.lastActiveAt,
        state: s.state,
      });
    }

    return students.map((s) => {
      const studentFlags = flagMap.get(s.id) ?? [];
      const sessionInfo = sessionMap.get(s.id);
      const queueStatus = this._deriveQueueStatus(s, studentFlags, sessionInfo);
      return {
        ...s,
        queueStatus,
        flags: studentFlags,
        sessionDurationSeconds: sessionInfo?.duration ?? 0,
        lastSessionAt: sessionInfo?.lastAt,
      };
    });
  }

  // ── Sort ───────────────────────────────────────────────────────────────────
  sort(students: EnrichedStudent[], sortBy: QueueSortOption): EnrichedStudent[] {
    return [...students].sort((a, b) => {
      switch (sortBy) {
        case 'alphabetical':
          return a.name.localeCompare(b.name);
        case 'admission_number':
          return a.admissionNumber.localeCompare(b.admissionNumber);
        case 'omr_number':
          return a.omrId.localeCompare(b.omrId);
        case 'completion':
          return (b.queueStatus === 'completed' ? 1 : 0) - (a.queueStatus === 'completed' ? 1 : 0);
        case 'recently_opened':
          return (b.lastSessionAt ?? 0) - (a.lastSessionAt ?? 0);
        case 'recently_updated':
          return (b.completionTimestamp ?? 0) - (a.completionTimestamp ?? 0);
        default:
          return a.name.localeCompare(b.name);
      }
    });
  }

  // ── Filter ─────────────────────────────────────────────────────────────────
  filter(students: EnrichedStudent[], filterBy: QueueFilterOption): EnrichedStudent[] {
    if (filterBy === 'all') return students;
    return students.filter((s) => {
      switch (filterBy) {
        case 'completed':   return s.queueStatus === 'completed';
        case 'incomplete':  return !['completed', 'locked'].includes(s.queueStatus);
        case 'paused':      return s.queueStatus === 'paused';
        case 'absent':      return s.queueStatus === 'absent';
        case 'requires_review': return s.queueStatus === 'requires_review';
        case 'locked':      return s.queueStatus === 'locked';
        case 'replacement': return s.queueStatus === 'replacement';
        case 'recently_opened':
          return !!s.lastSessionAt && Date.now() - s.lastSessionAt < 2 * 3600 * 1000;
        default: return true;
      }
    });
  }

  // ── Search ─────────────────────────────────────────────────────────────────
  search(students: EnrichedStudent[], query: string): EnrichedStudent[] {
    const q = query.toLowerCase().trim();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.admissionNumber.toLowerCase().includes(q) ||
        s.omrId.toLowerCase().includes(q) ||
        s.rollNumber.toLowerCase().includes(q)
    );
  }

  // ── Statistics ─────────────────────────────────────────────────────────────
  async computeStatistics(packageId: string, students: EnrichedStudent[]): Promise<QueueStatistics> {
    const total = students.length;
    const completed    = students.filter((s) => s.queueStatus === 'completed' || s.queueStatus === 'locked').length;
    const inProgress   = students.filter((s) => s.queueStatus === 'in_progress').length;
    const paused       = students.filter((s) => s.queueStatus === 'paused').length;
    const absent       = students.filter((s) => s.queueStatus === 'absent').length;
    const replacement  = students.filter((s) => s.queueStatus === 'replacement').length;
    const requiresReview = students.filter((s) => s.queueStatus === 'requires_review').length;
    const notStarted   = students.filter((s) => s.queueStatus === 'not_started' || s.queueStatus === 'ready').length;

    const completedWithTime = students.filter(
      (s) => (s.queueStatus === 'completed' || s.queueStatus === 'locked') && s.sessionDurationSeconds > 0
    );
    const avgTime = completedWithTime.length > 0
      ? Math.round(completedWithTime.reduce((acc, s) => acc + s.sessionDurationSeconds, 0) / completedWithTime.length)
      : 0;
    const completionPercent = total > 0 ? Math.round((completed / total) * 100 * 10) / 10 : 0;

    const stats: QueueStatistics = {
      packageId,
      totalStudents: total,
      completed,
      inProgress,
      paused,
      absent,
      replacement,
      requiresReview,
      notStarted,
      averageTimeSeconds: avgTime,
      completionPercent,
      updatedAt: Date.now(),
    };

    await queueStatisticsRepository.save(stats);
    return stats;
  }

  // ── Private Helpers ────────────────────────────────────────────────────────
  private _deriveQueueStatus(
    student: StudentRecord,
    flags: StudentFlagRecord[],
    session?: { duration: number; lastAt: number; state: string }
  ): StudentQueueStatus {
    // Flag-derived statuses (highest priority)
    if (flags.some((f) => f.flag === 'absent')) return 'absent';
    if (flags.some((f) => f.flag === 'replacement')) return 'replacement';
    if (flags.some((f) => f.flag === 'requires_review')) return 'requires_review';

    // Session-derived statuses
    if (session) {
      if (session.state === 'locked' || session.state === 'completed') return 'completed';
      if (session.state === 'in_progress' || session.state === 'opened') return 'in_progress';
      if (session.state === 'paused') return 'paused';
    }

    // Fall back to base student status
    if (student.status === 'completed' || student.status === 'synced') return 'completed';
    if (student.status === 'in_progress') return 'in_progress';
    return 'not_started';
  }
}

export const queueManager = new QueueManager();
