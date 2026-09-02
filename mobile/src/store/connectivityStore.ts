import { create } from 'zustand';

import { connectivityService } from '@/services/ConnectivityService';
import { logger } from '@/utils/logger';
import type { ConnectivityState, NetworkType } from '@/types/auth';

const log = logger.create('ConnectivityStore');

interface ConnectivityStoreState extends ConnectivityState {
  isInitialised: boolean;

  initialise: () => Promise<void>;
  startListening: () => void;
  stopListening: () => void;
  refreshState: () => Promise<void>;
}

export const useConnectivityStore = create<ConnectivityStoreState>((set) => ({
  isOnline: true,
  networkType: 'unknown' as NetworkType,
  isExpensive: false,
  isRoaming: false,
  latencyMs: null,
  isInitialised: false,

  initialise: async () => {
    log.info('Initialising connectivity store');
    const state = await connectivityService.getState();
    set({ ...state, isInitialised: true });
    log.info('Connectivity state loaded', { isOnline: state.isOnline, type: state.networkType });
  },

  startListening: () => {
    connectivityService.startMonitoring();
    connectivityService.addListener((state) => {
      set(state);
      if (!state.isOnline) {
        log.warn('Device went offline');
      }
    });
  },

  stopListening: () => {
    connectivityService.stopMonitoring();
  },

  refreshState: async () => {
    const state = await connectivityService.getState();
    set(state);
  },
}));
