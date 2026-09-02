// ============================================================
// IVisionProvider — Strategy pattern interface for Vision providers
// ============================================================

import type { VisionResult, VisionProviderType } from '@/types/workspace';

export interface VisionAnalysisParams {
  imagePath: string;
  enhancedImagePath?: string;
  studentId: string;
  packageId: string;
  scanSessionId: string;
  questionCount: number;
}

export interface IVisionProvider {
  readonly providerType: VisionProviderType;
  analyze(params: VisionAnalysisParams): Promise<VisionResult>;
  isAvailable(): boolean;
}
