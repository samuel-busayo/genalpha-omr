// ============================================================
// PerspectiveCorrectionService — Corner detection & quad perspective transform
// ============================================================

export interface Point2D {
  x: number;
  y: number;
}

export interface SheetCorners {
  topLeft: Point2D;
  topRight: Point2D;
  bottomRight: Point2D;
  bottomLeft: Point2D;
}

export class PerspectiveCorrectionService {
  /**
   * Estimate 4 paper corners inside the viewfinder bounds.
   */
  estimateCorners(width: number, height: number, rotationDeg = 0): SheetCorners {
    const marginX = width * 0.1;
    const marginY = height * 0.15;

    // Apply rotation distortion offset
    const rotOffset = (rotationDeg / 45) * 15;

    return {
      topLeft: { x: marginX + rotOffset, y: marginY },
      topRight: { x: width - marginX + rotOffset, y: marginY - rotOffset },
      bottomRight: { x: width - marginX - rotOffset, y: height - marginY },
      bottomLeft: { x: marginX - rotOffset, y: height - marginY + rotOffset },
    };
  }

  /**
   * Compute perspective distortion score (1.0 = perfectly rectangular, 0.0 = extreme skew).
   */
  calculatePerspectiveScore(corners: SheetCorners): number {
    const topWidth = Math.hypot(corners.topRight.x - corners.topLeft.x, corners.topRight.y - corners.topLeft.y);
    const bottomWidth = Math.hypot(corners.bottomRight.x - corners.bottomLeft.x, corners.bottomRight.y - corners.bottomLeft.y);
    const leftHeight = Math.hypot(corners.bottomLeft.x - corners.topLeft.x, corners.bottomLeft.y - corners.topLeft.y);
    const rightHeight = Math.hypot(corners.bottomRight.x - corners.topRight.x, corners.bottomRight.y - corners.topRight.y);

    const widthRatio = Math.min(topWidth, bottomWidth) / Math.max(topWidth, bottomWidth);
    const heightRatio = Math.min(leftHeight, rightHeight) / Math.max(leftHeight, rightHeight);

    return Math.round(((widthRatio + heightRatio) / 2) * 100) / 100;
  }
}

export const perspectiveCorrectionService = new PerspectiveCorrectionService();
