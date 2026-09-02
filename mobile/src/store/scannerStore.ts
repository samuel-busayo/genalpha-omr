// ============================================================
// scannerStore — Camera scanner state, frame metrics, torch, flash, auto-capture
// ============================================================

import { create } from 'zustand';
import type { ImageQualityMetrics, FlashMode, ScanSessionState } from '@/types/workspace';

interface ScannerState {
  sessionState: ScanSessionState;
  flashMode: FlashMode;
  isTorchOn: boolean;
  isGridOn: boolean;
  isAutoCaptureOn: boolean;
  qualityMetrics: ImageQualityMetrics | null;
  isAcceptable: boolean;

  setSessionState: (state: ScanSessionState) => void;
  setFlashMode: (mode: FlashMode) => void;
  setTorch: (v: boolean) => void;
  setGrid: (v: boolean) => void;
  setAutoCapture: (v: boolean) => void;
  setQualityMetrics: (metrics: ImageQualityMetrics, isAcceptable: boolean) => void;
}

export const useScannerStore = create<ScannerState>((set) => ({
  sessionState: 'idle',
  flashMode: 'off',
  isTorchOn: false,
  isGridOn: false,
  isAutoCaptureOn: true,
  qualityMetrics: null,
  isAcceptable: false,

  setSessionState: (sessionState) => set({ sessionState }),
  setFlashMode: (flashMode) => set({ flashMode }),
  setTorch: (isTorchOn) => set({ isTorchOn }),
  setGrid: (isGridOn) => set({ isGridOn }),
  setAutoCapture: (isAutoCaptureOn) => set({ isAutoCaptureOn }),
  setQualityMetrics: (qualityMetrics, isAcceptable) => set({ qualityMetrics, isAcceptable }),
}));
