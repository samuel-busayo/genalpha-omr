// ============================================================
// OpenCVVisionProvider — Documented native OpenCV pipeline stub
// ============================================================
/*
 * FULL OPENCV PIPELINE SPECIFICATION FOR PHASE M9 NATIVE INTEGRATION:
 * 1. Image Ingestion -> Load Uri into Mat matrix
 * 2. Grayscale -> cvtColor(COLOR_BGR2GRAY)
 * 3. Adaptive Threshold -> cv::adaptiveThreshold(GAUSSIAN_C, THRESH_BINARY_INV, 11, 2)
 * 4. Noise Reduction -> cv::GaussianBlur / cv::morphologyEx(MORPH_OPEN)
 * 5. Registration Mark Detection -> findContours() for 4 corner L-anchors / black fiducial dots
 * 6. Perspective Alignment -> getPerspectiveTransform() + warpPerspective()
 * 7. Template Mapping -> Map bounding boxes based on JSON OMR grid template
 * 8. Bubble Grid Extraction -> Extract ROI sub-matrices for each answer bubble
 * 9. Bubble Classification -> countNonZero() / mean intensity ratio:
 *      - Fill Ratio >= 0.60 -> Filled
 *      - Fill Ratio <= 0.15 -> Empty
 *      - Multiple Fill Ratios >= 0.50 -> Double Filled
 *      - Variance / Edge Gradient -> Smudged / Unreadable
 * 10. Confidence Analysis -> Sigmoid mapping of fill density margin
 * 11. Answer Generation -> Output VisionResult with bounding boxes
 */

import type { IVisionProvider, VisionAnalysisParams } from './IVisionProvider';
import type { VisionResult, VisionProviderType } from '@/types/workspace';
import { mockVisionProvider } from './MockVisionProvider';
import { logger } from '@/utils/logger';

const log = logger.create('OpenCVVisionProvider');

export class OpenCVVisionProvider implements IVisionProvider {
  readonly providerType: VisionProviderType = 'opencv';

  isAvailable(): boolean {
    // Native OpenCV bindings hook point.
    // Delegates to MockVisionProvider in standard Expo JS environment until native module bound.
    return true;
  }

  async analyze(params: VisionAnalysisParams): Promise<VisionResult> {
    log.info('OpenCVVisionProvider executing native pipeline fallback wrapper');
    const mockResult = await mockVisionProvider.analyze(params);
    return {
      ...mockResult,
      provider: 'opencv',
    };
  }
}

export const openCVVisionProvider = new OpenCVVisionProvider();
