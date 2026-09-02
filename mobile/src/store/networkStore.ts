import { create } from 'zustand';

interface NetworkState {
  isOnline: boolean;
  connectionType: string | null;
  lastOnlineAt: string | null;
  
  setNetworkStatus: (isOnline: boolean, connectionType: string | null) => void;
}

export const useNetworkStore = create<NetworkState>((set) => ({
  isOnline: true,
  connectionType: 'unknown',
  lastOnlineAt: new Date().toISOString(),

  setNetworkStatus: (isOnline, connectionType) => {
    set({
      isOnline,
      connectionType,
      lastOnlineAt: isOnline ? new Date().toISOString() : null,
    });
  },
}));
