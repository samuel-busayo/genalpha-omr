// ============================================================
// SessionTimer.test.ts — Unit tests for SessionTimer
// ============================================================

import { SessionTimer } from '@/services/SessionTimer';

describe('SessionTimer', () => {
  let timer: SessionTimer;

  beforeEach(() => {
    timer = new SessionTimer();
  });

  it('returns 0 elapsed seconds before start', () => {
    expect(timer.getElapsedSeconds()).toBe(0);
  });

  it('reports not paused initially', () => {
    expect(timer.isPaused()).toBe(false);
  });

  it('starts timer and reports positive elapsed after delay', () => {
    jest.useFakeTimers();
    timer.start();
    jest.advanceTimersByTime(5000);
    expect(timer.getElapsedSeconds()).toBeGreaterThanOrEqual(4);
    jest.useRealTimers();
  });

  it('reports paused when paused', () => {
    timer.start();
    timer.pause();
    expect(timer.isPaused()).toBe(true);
  });

  it('does not advance elapsed while paused', () => {
    jest.useFakeTimers();
    timer.start();
    jest.advanceTimersByTime(3000);
    timer.pause();
    const atPause = timer.getElapsedSeconds();
    jest.advanceTimersByTime(5000);
    expect(timer.getElapsedSeconds()).toBe(atPause);
    jest.useRealTimers();
  });

  it('resumes and continues tracking after resume', () => {
    jest.useFakeTimers();
    timer.start();
    jest.advanceTimersByTime(3000);
    timer.pause();
    jest.advanceTimersByTime(10000);
    timer.resume();
    jest.advanceTimersByTime(2000);
    // Should be ~5s (3 before pause + 2 after resume, pause gap excluded)
    expect(timer.getElapsedSeconds()).toBeGreaterThanOrEqual(4);
    jest.useRealTimers();
  });

  it('formats elapsed time as MM:SS when under 1 hour', () => {
    timer.restore(Date.now() - 75_000, 75);
    const formatted = timer.formatElapsed();
    expect(formatted).toMatch(/^\d{2}:\d{2}$/);
  });

  it('formats elapsed time as H:MM:SS for 1+ hour sessions', () => {
    timer.restore(Date.now() - 3700_000, 3700);
    const formatted = timer.formatElapsed();
    expect(formatted).toMatch(/^\d+:\d{2}:\d{2}$/);
  });

  it('returns snapshot with all fields', () => {
    timer.start();
    const snap = timer.getSnapshot();
    expect(snap).toHaveProperty('startedAt');
    expect(snap).toHaveProperty('elapsedSeconds');
    expect(snap).toHaveProperty('isPaused');
  });
});
