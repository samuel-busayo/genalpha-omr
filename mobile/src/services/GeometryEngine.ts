// ============================================================
// GeometryEngine — Authoritative OMR sheet geometry & template layout parser
// ============================================================

import { logger } from '@/utils/logger';

const log = logger.create('GeometryEngine');

export interface Point {
  x: number;
  y: number;
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BubbleTarget {
  questionNumber: number;
  optionIndex: number;
  optionLabel: string;
  center: Point;
  radius: number;
}

export interface OMRTemplateLayout {
  pageSize: { width: number; height: number };
  orientation: 'portrait' | 'landscape';
  registrationTargets: {
    topLeft: Point;
    topRight: Point;
    bottomLeft: Point;
    bottomRight: Point;
  };
  qrRegion: BoundingBox;
  studentIdRegion?: BoundingBox;
  bubbles: BubbleTarget[];
  alignmentTolerancePx: number;
}

export class GeometryEngine {
  /**
   * Parse layout manifest object into typed OMRTemplateLayout representation
   */
  parseLayoutManifest(raw: any, questionCount = 50, optionMode = 'A-D'): OMRTemplateLayout { // eslint-disable-line @typescript-eslint/no-explicit-any
    const width = raw?.width || 210; // A4 mm
    const height = raw?.height || 297;

    const registrationTargets = {
      topLeft: raw?.registrationTargets?.topLeft || { x: 15, y: 15 },
      topRight: raw?.registrationTargets?.topRight || { x: width - 15, y: 15 },
      bottomLeft: raw?.registrationTargets?.bottomLeft || { x: 15, y: height - 15 },
      bottomRight: raw?.registrationTargets?.bottomRight || { x: width - 15, y: height - 15 },
    };

    const qrRegion = raw?.qrRegion || { x: width - 50, y: 15, width: 35, height: 35 };

    const bubbles: BubbleTarget[] = [];
    const optionLabels = optionMode.split('-');
    const optionCount = optionLabels.length > 1 ? optionLabels.length : 4;

    // Generate calculated grid coordinates if not explicitly supplied in JSON
    if (raw?.bubbles && Array.isArray(raw.bubbles) && raw.bubbles.length > 0) {
      for (const b of raw.bubbles) {
        bubbles.push({
          questionNumber: b.questionNumber,
          optionIndex: b.optionIndex,
          optionLabel: b.optionLabel || String.fromCharCode(65 + b.optionIndex),
          center: { x: b.x, y: b.y },
          radius: b.radius || 3.5,
        });
      }
    } else {
      // Deterministic layout formula matching portal generator
      const startX = 30;
      const startY = 70;
      const rowHeight = 4.2;
      const colWidth = 6.0;

      for (let q = 1; q <= questionCount; q++) {
        const colGroup = Math.floor((q - 1) / 25);
        const rowInGroup = (q - 1) % 25;
        const qX = startX + colGroup * 80;
        const qY = startY + rowInGroup * rowHeight;

        for (let opt = 0; opt < optionCount; opt++) {
          bubbles.push({
            questionNumber: q,
            optionIndex: opt,
            optionLabel: String.fromCharCode(65 + opt),
            center: { x: qX + 15 + opt * colWidth, y: qY },
            radius: 3.5,
          });
        }
      }
    }

    log.info('OMR template layout parsed', {
      bubblesCount: bubbles.length,
      questionCount,
      pageSize: `${width}x${height}`,
    });

    return {
      pageSize: { width, height },
      orientation: 'portrait',
      registrationTargets,
      qrRegion,
      bubbles,
      alignmentTolerancePx: raw?.alignmentTolerancePx || 8.0,
    };
  }
}

export const geometryEngine = new GeometryEngine();
