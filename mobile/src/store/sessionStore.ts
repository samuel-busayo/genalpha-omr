// ============================================================
// sessionStore — Active marking session state, timer ticks, state machine
// ============================================================

import { create } from 'zustand';
import type { MarkingSession, MarkingSessionState } from '@/types/workspace';

interface SessionState {
  activeSession: MarkingSession | null;
  elapsedSeconds: number;
  isTimerRunning: boolean;

  setSession: (session: MarkingSession | null) => void;
  updateState: (state: MarkingSessionState) => void;
  tickTimer: () => void;
  resetTimer: () => void;
  setElapsed: (seconds: number) => void;
}

export const useSessionStore = create<SessionState>((set) => ({
  activeSession: null,
  elapsedSeconds: 0,
  isTimerRunning: false,

  setSession: (session) =>
    set({
      activeSession: session,
      isTimerRunning: session?.state === 'in_progress',
    }),

  updateState: (state) =>
    set((s) => ({
      activeSession: s.activeSession ? { ...s.activeSession, state } : null,
      isTimerRunning: state === 'in_progress',
    })),

  tickTimer: () =>
    set((s) => ({
      elapsedSeconds: s.isTimerRunning ? s.elapsedSeconds + 1 : s.elapsedSeconds,
    })),

  resetTimer: () => set({ elapsedSeconds: 0 }),

  setElapsed: (seconds) => set({ elapsedSeconds: seconds }),
}));
