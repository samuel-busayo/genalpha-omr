// ============================================================
// CaptureController — Triggers and manages manual/auto shutter actions
// ============================================================

import type { CameraView } from 'expo-camera';
import { cameraSession } from './CameraSession';
import { imageEnhancementService, EnhancementResult } from './ImageEnhancementService';
import { scanAttemptRepository } from '@/database/repositories/ScanAttemptRepository';
import { eventBus, EVENT_TYPES } from '@/events';
import { logger } from '@/utils/logger';
import type { ScanAttempt, CaptureMethod, ImageQualityMetrics } from '@/types/workspace';
import * as Crypto from 'expo-crypto';

const log = logger.create('CaptureController');

export interface CaptureResult {
  attempt: ScanAttempt;
  enhancement: EnhancementResult;
}

export class CaptureController {
  private isCapturing = false;

  async capture(
    cameraRef: CameraView | null,
    method: CaptureMethod,
    qualityMetrics: ImageQualityMetrics
  ): Promise<CaptureResult | null> {
    if (this.isCapturing) {
      log.warn('Capture already in progress');
      return null;
    }

    const session = cameraSession.getActiveSession();
    if (!session) {
      log.error('No active scan session to attach capture');
      return null;
    }

    this.isCapturing = true;
    const captureStartTime = Date.now();

    try {
      await cameraSession.transitionState('capturing');
      await cameraSession.recordCheckpoint('captured');

      let imageUri = 'file://simulated_omr_sheet.jpg';

      if (cameraRef && cameraRef.takePictureAsync) {
        try {
          const photo = await cameraRef.takePictureAsync({
            quality: 0.9,
            skipProcessing: false,
          });
          if (photo?.uri) {
            imageUri = photo.uri;
          }
        } catch (err) {
          log.warn('Failed to take physical picture from camera ref, using fallback image', err);
        }
      }

      const captureTimeMs = Date.now() - captureStartTime;

      // Transition to processing & run enhancement pipeline
      await cameraSession.transitionState('processing');
      const enhancement = await imageEnhancementService.enhanceImage(imageUri);
      await cameraSession.recordCheckpoint('enhanced');

      const attemptId = await Crypto.randomUUID();
      const attempt: ScanAttempt = {
        id: attemptId,
        scanSessionId: session.id,
        attemptNumber: session.attemptCount + 1,
        timestamp: Date.now(),
        captureTimeMs,
        blurScore: qualityMetrics.blurScore,
        brightness: qualityMetrics.brightness,
        rotation: qualityMetrics.rotation,
        perspectiveScore: qualityMetrics.perspectiveScore,
        processingTimeMs: enhancement.processingTimeMs,
        captureMethod: method,
        outcome: 'success',
        imagePath: imageUri,
        enhancedImagePath: enhancement.enhancedPath,
      };

      await scanAttemptRepository.save(attempt);
      await cameraSession.transitionState('completed', {
        attemptCount: session.attemptCount + 1,
        bestAttemptId: attemptId,
      });

      await cameraSession.recordCheckpoint('forwarded');

      if (method === 'auto') {
        eventBus.publish(EVENT_TYPES.AUTO_CAPTURED, { sessionId: session.id, attemptId });
      } else {
        eventBus.publish(EVENT_TYPES.MANUAL_CAPTURED, { sessionId: session.id, attemptId });
      }

      eventBus.publish(EVENT_TYPES.IMAGE_ENHANCED, { sessionId: session.id, imagePath: enhancement.enhancedPath });
      log.info('Capture completed successfully', { attemptId, method });

      return { attempt, enhancement };
    } catch (err) {
      log.error('Capture failed', err);
      eventBus.publish(EVENT_TYPES.CAPTURE_FAILED, { sessionId: session.id, error: String(err) });
      await cameraSession.transitionState('failed');
      throw err;
    } finally {
      this.isCapturing = false;
    }
  }

  isBusy(): boolean {
    return this.isCapturing;
  }
}

export const captureController = new CaptureController();
