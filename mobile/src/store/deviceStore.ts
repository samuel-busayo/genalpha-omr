import { create } from 'zustand';

import { deviceService } from '@/services/DeviceService';
import { logger } from '@/utils/logger';
import type { DeviceIdentity } from '@/types/auth';

const log = logger.create('DeviceStore');

interface DeviceState {
  device: DeviceIdentity | null;
  isRegistered: boolean;
  isInitialised: boolean;

  initialise: () => Promise<void>;
  setDevice: (device: DeviceIdentity) => void;
  markRegistered: () => void;
  recordLogin: () => Promise<void>;
  recordSync: () => Promise<void>;
}

export const useDeviceStore = create<DeviceState>((set) => ({
  device: null,
  isRegistered: false,
  isInitialised: false,

  initialise: async () => {
    try {
      log.info('Initialising device identity');
      const identity = await deviceService.getOrCreateIdentity();
      set({ device: identity, isInitialised: true });
      log.info('Device identity loaded', { uuid: identity.uuid });
    } catch (err) {
      log.error('Failed to initialise device store', err);
      set({ isInitialised: true });
    }
  },

  setDevice: (device) => set({ device }),

  markRegistered: () => set({ isRegistered: true }),

  recordLogin: async () => {
    await deviceService.recordLogin();
    const updated = await deviceService.getOrCreateIdentity();
    set({ device: updated });
  },

  recordSync: async () => {
    await deviceService.recordSync();
    const updated = await deviceService.getOrCreateIdentity();
    set({ device: updated });
  },
}));
