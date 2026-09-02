// ============================================================
// AnalyzeImageCommand — Run Vision recognition on captured OMR image
// ============================================================

import type { Command } from './Command';
import { visionEngine } from '@/services/VisionEngine';
import { useVisionStore } from '@/store/visionStore';
import type { VisionResult } from '@/types/workspace';

export interface AnalyzeImagePayload {
  imagePath: string;
  enhancedImagePath?: string;
  studentId: string;
  packageId: string;
  scanSessionId: string;
  questionCount: number;
}

export class AnalyzeImageCommand implements Command<VisionResult, AnalyzeImagePayload> {
  async execute(payload: AnalyzeImagePayload): Promise<VisionResult> {
    useVisionStore.getState().setAnalyzing(true);
    try {
      const result = await visionEngine.processScan(payload);
      useVisionStore.getState().setResult(result);
      return result;
    } finally {
      useVisionStore.getState().setAnalyzing(false);
    }
  }
}

export const analyzeImageCommand = new AnalyzeImageCommand();
