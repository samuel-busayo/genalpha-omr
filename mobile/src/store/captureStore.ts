// ============================================================
// captureStore — Holds captured & enhanced image assets for review
// ============================================================

import { create } from 'zustand';
import type { ScanAttempt, QRPayload } from '@/types/workspace';

interface CaptureState {
  latestAttempt: ScanAttempt | null;
  qrPayload: QRPayload | null;
  setLatestAttempt: (attempt: ScanAttempt | null) => void;
  setQRPayload: (payload: QRPayload | null) => void;
  clear: () => void;
}

export const useCaptureStore = create<CaptureState>((set) => ({
  latestAttempt: null,
  qrPayload: null,

  setLatestAttempt: (latestAttempt) => set({ latestAttempt }),
  setQRPayload: (qrPayload) => set({ qrPayload }),
  clear: () => set({ latestAttempt: null, qrPayload: null }),
}));
