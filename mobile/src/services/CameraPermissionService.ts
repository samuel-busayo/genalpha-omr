// ============================================================
// CameraPermissionService — Request and check camera permissions
// ============================================================

import { Camera } from 'expo-camera';
import { logger } from '@/utils/logger';

const log = logger.create('CameraPermissionService');

export class CameraPermissionService {
  async checkPermissions(): Promise<boolean> {
    try {
      const status = await Camera.getCameraPermissionsAsync();
      log.debug('Camera permission check result', { status: status.status, granted: status.granted });
      return status.granted;
    } catch (err) {
      log.error('Failed to check camera permissions', err);
      return false;
    }
  }

  async requestPermissions(): Promise<boolean> {
    try {
      const status = await Camera.requestCameraPermissionsAsync();
      log.info('Camera permission requested', { granted: status.granted });
      return status.granted;
    } catch (err) {
      log.error('Failed to request camera permissions', err);
      return false;
    }
  }
}

export const cameraPermissionService = new CameraPermissionService();
