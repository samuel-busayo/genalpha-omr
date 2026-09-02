// ============================================================
// SessionTimer — Tracks elapsed time, pause deltas, and total working time
// ============================================================

export interface TimerSnapshot {
  startedAt: number;
  pausedAt?: number;
  totalPausedMs: number;
  elapsedSeconds: number;
  isPaused: boolean;
}

export class SessionTimer {
  private startedAt: number = 0;
  private pausedAt?: number;
  private totalPausedMs: number = 0;

  start(): void {
    this.startedAt = Date.now();
    this.pausedAt = undefined;
    this.totalPausedMs = 0;
  }

  pause(): void {
    if (!this.pausedAt) {
      this.pausedAt = Date.now();
    }
  }

  resume(): void {
    if (this.pausedAt) {
      this.totalPausedMs += Date.now() - this.pausedAt;
      this.pausedAt = undefined;
    }
  }

  /** Restore timer from a previously persisted snapshot */
  restore(startedAt: number, durationSeconds: number): void {
    this.startedAt = Date.now() - durationSeconds * 1000;
    this.pausedAt = undefined;
    this.totalPausedMs = 0;
  }

  getElapsedSeconds(): number {
    if (this.startedAt === 0) return 0;
    const now = this.pausedAt ?? Date.now();
    const activeMs = now - this.startedAt - this.totalPausedMs;
    return Math.max(0, Math.floor(activeMs / 1000));
  }

  isPaused(): boolean {
    return !!this.pausedAt;
  }

  getSnapshot(): TimerSnapshot {
    return {
      startedAt: this.startedAt,
      pausedAt: this.pausedAt,
      totalPausedMs: this.totalPausedMs,
      elapsedSeconds: this.getElapsedSeconds(),
      isPaused: this.isPaused(),
    };
  }

  formatElapsed(): string {
    const secs = this.getElapsedSeconds();
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
}

export const sessionTimer = new SessionTimer();
