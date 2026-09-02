import { create } from 'zustand';

import { biometricService } from '@/services/BiometricService';
import { logger } from '@/utils/logger';
import type { BiometricCapability } from '@/types/auth';

const log = logger.create('BiometricStore');

interface BiometricState {
  capability: BiometricCapability;
  isEnabled: boolean;
  isAuthenticating: boolean;
  isInitialised: boolean;

  initialise: () => Promise<void>;
  setEnabled: (enabled: boolean) => Promise<void>;
  authenticate: (reason: string) => Promise<boolean>;
}

const defaultCapability: BiometricCapability = {
  isAvailable: false,
  isEnrolled: false,
  supportedTypes: [],
};

export const useBiometricStore = create<BiometricState>((set) => ({
  capability: defaultCapability,
  isEnabled: false,
  isAuthenticating: false,
  isInitialised: false,

  initialise: async () => {
    try {
      log.info('Initialising biometric store');
      const [capability, isEnabled] = await Promise.all([
        biometricService.getCapability(),
        biometricService.isEnabled(),
      ]);
      set({ capability, isEnabled, isInitialised: true });
      log.info('Biometric state loaded', {
        available: capability.isAvailable,
        enrolled: capability.isEnrolled,
        enabled: isEnabled,
      });
    } catch (err) {
      log.error('Failed to initialise biometric store', err);
      set({ isInitialised: true });
    }
  },

  setEnabled: async (enabled) => {
    await biometricService.setEnabled(enabled);
    set({ isEnabled: enabled });
    log.info(`Biometric login ${enabled ? 'enabled' : 'disabled'}`);
  },

  authenticate: async (reason) => {
    set({ isAuthenticating: true });
    try {
      const success = await biometricService.authenticate(reason);
      return success;
    } finally {
      set({ isAuthenticating: false });
    }
  },
}));
