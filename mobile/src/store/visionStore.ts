// ============================================================
// visionStore — Recognition processing state, current VisionResult, answers
// ============================================================

import { create } from 'zustand';
import type { VisionResult, AnswerRecord, ScoreRecord } from '@/types/workspace';

interface VisionState {
  isAnalyzing: boolean;
  activeResult: VisionResult | null;
  answers: AnswerRecord[];
  activeScore: ScoreRecord | null;

  setAnalyzing: (v: boolean) => void;
  setResult: (result: VisionResult | null) => void;
  setAnswers: (answers: AnswerRecord[]) => void;
  setScore: (score: ScoreRecord | null) => void;
  updateAnswer: (answer: AnswerRecord) => void;
}

export const useVisionStore = create<VisionState>((set) => ({
  isAnalyzing: false,
  activeResult: null,
  answers: [],
  activeScore: null,

  setAnalyzing: (isAnalyzing) => set({ isAnalyzing }),
  setResult: (activeResult) => set({
    activeResult,
    answers: activeResult?.answers ?? [],
  }),
  setAnswers: (answers) => set({ answers }),
  setScore: (activeScore) => set({ activeScore }),

  updateAnswer: (answer) =>
    set((state) => ({
      answers: state.answers.map((a) => (a.questionNumber === answer.questionNumber ? answer : a)),
    })),
}));
