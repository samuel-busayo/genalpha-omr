// ============================================================
// PermissionService — Centralized runtime permission manager
// Never request permissions directly inside screens
// ============================================================

import { Camera } from 'expo-camera';
import * as MediaLibrary from 'expo-media-library';
import * as LocalAuthentication from 'expo-local-authentication';
import { Platform, Linking } from 'react-native';

import { logger } from '@/utils/logger';
import type { AppPermission, PermissionStatus } from '@/types/auth';

const log = logger.create('PermissionService');

/** Map expo permission status strings to our internal PermissionStatus type */
function mapStatus(status: string | undefined): PermissionStatus {
  switch (status) {
    case 'granted': return 'granted';
    case 'denied': return 'denied';
    case 'restricted': return 'restricted';
    case 'limited': return 'limited';
    default: return 'undetermined';
  }
}

class PermissionService {
  /**
   * Check the current status of a permission.
   */
  async check(permission: AppPermission): Promise<PermissionStatus> {
    if (Platform.OS === 'web') return 'granted';

    try {
      switch (permission) {
        case 'camera': {
          const { status } = await Camera.getCameraPermissionsAsync();
          return mapStatus(status);
        }
        case 'mediaLibrary': {
          const { status } = await MediaLibrary.getPermissionsAsync();
          return mapStatus(status);
        }
        case 'biometric': {
          const isAvailable = await LocalAuthentication.hasHardwareAsync();
          const isEnrolled = await LocalAuthentication.isEnrolledAsync();
          return isAvailable && isEnrolled ? 'granted' : 'denied';
        }
        case 'notifications': {
          // Handled by expo-notifications when integrated in future phases
          return 'undetermined';
        }
        default:
          return 'undetermined';
      }
    } catch (err) {
      log.warn(`Failed to check permission: ${permission}`, err);
      return 'undetermined';
    }
  }

  /**
   * Request a permission from the user.
   * Returns the resulting status.
   */
  async request(permission: AppPermission): Promise<PermissionStatus> {
    if (Platform.OS === 'web') return 'granted';

    log.info(`Requesting permission: ${permission}`);
    try {
      switch (permission) {
        case 'camera': {
          const { status } = await Camera.requestCameraPermissionsAsync();
          return mapStatus(status);
        }
        case 'mediaLibrary': {
          const { status } = await MediaLibrary.requestPermissionsAsync();
          return mapStatus(status);
        }
        case 'biometric': {
          // Biometric "permission" is hardware availability — cannot request
          return this.check('biometric');
        }
        case 'notifications': {
          return 'undetermined';
        }
        default:
          return 'undetermined';
      }
    } catch (err) {
      log.warn(`Failed to request permission: ${permission}`, err);
      return 'denied';
    }
  }

  /**
   * Open the device Settings app so the user can manually grant permissions.
   */
  async openSettings(): Promise<void> {
    try {
      await Linking.openSettings();
    } catch (err) {
      log.warn('Failed to open settings', err);
    }
  }

  /**
   * Check all required permissions in batch.
   */
  async checkAll(): Promise<Record<AppPermission, PermissionStatus>> {
    const permissions: AppPermission[] = ['camera', 'mediaLibrary', 'biometric', 'notifications'];
    const results = await Promise.all(permissions.map((p) => this.check(p)));
    return permissions.reduce(
      (acc, p, i) => ({ ...acc, [p]: results[i] }),
      {} as Record<AppPermission, PermissionStatus>,
    );
  }
}

export const permissionService = new PermissionService();
