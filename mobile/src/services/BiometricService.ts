// ============================================================
// BiometricService — Biometric authentication abstraction
// Supports fingerprint, Face ID, and Touch ID
// ============================================================

import * as LocalAuthentication from 'expo-local-authentication';
import { Platform } from 'react-native';

import { logger } from '@/utils/logger';
import { secureStorage } from '@/storage/secureStorage';
import type { BiometricCapability, BiometricType } from '@/types/auth';

const log = logger.create('BiometricService');

class BiometricService {
  /**
   * Get device biometric capabilities.
   */
  async getCapability(): Promise<BiometricCapability> {
    if (Platform.OS === 'web') {
      return { isAvailable: false, isEnrolled: false, supportedTypes: [] };
    }

    try {
      const isAvailable = await LocalAuthentication.hasHardwareAsync();
      const isEnrolled = isAvailable ? await LocalAuthentication.isEnrolledAsync() : false;

      const authenticatorTypes = isAvailable
        ? await LocalAuthentication.supportedAuthenticationTypesAsync()
        : [];

      const supportedTypes: BiometricType[] = authenticatorTypes.map((t) => {
        switch (t) {
          case LocalAuthentication.AuthenticationType.FINGERPRINT:
            return 'fingerprint';
          case LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION:
            return 'facial_recognition';
          case LocalAuthentication.AuthenticationType.IRIS:
            return 'iris';
          default:
            return 'fingerprint';
        }
      });

      return { isAvailable, isEnrolled, supportedTypes };
    } catch (err) {
      log.warn('Failed to check biometric capability', err);
      return { isAvailable: false, isEnrolled: false, supportedTypes: [] };
    }
  }

  /**
   * Prompt the user for biometric authentication.
   * Returns true if successful, false otherwise.
   */
  async authenticate(reason: string): Promise<boolean> {
    if (Platform.OS === 'web') {
      log.warn('Biometric not supported on web');
      return false;
    }

    try {
      log.info('Initiating biometric prompt', { reason });
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: reason,
        cancelLabel: 'Use Password',
        disableDeviceFallback: false,
        fallbackLabel: 'Use Password',
      });

      if (result.success) {
        log.info('Biometric authentication successful');
        return true;
      }

      log.warn('Biometric authentication failed', {
        error: result.error,
        warning: result.warning,
      });
      return false;
    } catch (err) {
      log.error('Biometric authentication error', err);
      return false;
    }
  }

  /**
   * Check if the user has enabled biometric login in preferences.
   */
  async isEnabled(): Promise<boolean> {
    return secureStorage.getBiometricEnabled();
  }

  /**
   * Enable or disable biometric login preference.
   */
  async setEnabled(enabled: boolean): Promise<void> {
    log.info(`Biometric login ${enabled ? 'enabled' : 'disabled'}`);
    await secureStorage.setBiometricEnabled(enabled);
  }

  /**
   * Full check: is biometric available AND enrolled AND enabled by user?
   */
  async isReadyToUse(): Promise<boolean> {
    const [capability, enabled] = await Promise.all([
      this.getCapability(),
      this.isEnabled(),
    ]);
    return capability.isAvailable && capability.isEnrolled && enabled;
  }
}

export const biometricService = new BiometricService();
