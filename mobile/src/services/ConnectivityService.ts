// ============================================================
// ConnectivityService — Network state monitor
// Tracks online/offline, network type, latency
// ============================================================

import NetInfo, { NetInfoState, NetInfoSubscription } from '@react-native-community/netinfo';
import { logger } from '@/utils/logger';
import type { ConnectivityState, NetworkType } from '@/types/auth';

const log = logger.create('ConnectivityService');

function mapNetworkType(netInfoType: string | null): NetworkType {
  switch (netInfoType) {
    case 'wifi': return 'wifi';
    case 'cellular': return 'cellular';
    case 'ethernet': return 'ethernet';
    case 'none': return 'none';
    default: return 'unknown';
  }
}

function buildState(netInfo: NetInfoState): ConnectivityState {
  return {
    isOnline: netInfo.isConnected === true && netInfo.isInternetReachable !== false,
    networkType: mapNetworkType(netInfo.type),
    isExpensive: !!(netInfo.details && 'isConnectionExpensive' in netInfo.details
      ? (netInfo.details as { isConnectionExpensive?: boolean }).isConnectionExpensive
      : false),
    isRoaming: !!(netInfo.details && 'isRoaming' in netInfo.details
      ? (netInfo.details as { isRoaming?: boolean }).isRoaming
      : false),
    latencyMs: null, // populated by estimateLatency()
  };
}

class ConnectivityService {
  private subscription: NetInfoSubscription | null = null;
  private listeners: Array<(state: ConnectivityState) => void> = [];

  /**
   * Get current connectivity state.
   */
  async getState(): Promise<ConnectivityState> {
    try {
      const netInfo = await NetInfo.fetch();
      return buildState(netInfo);
    } catch (err) {
      log.warn('Failed to fetch network state', err);
      return {
        isOnline: false,
        networkType: 'unknown',
        isExpensive: false,
        isRoaming: false,
        latencyMs: null,
      };
    }
  }

  /**
   * Start monitoring connectivity changes.
   * Emits events to all registered listeners.
   */
  startMonitoring(): void {
    if (this.subscription) return;
    log.info('Starting connectivity monitoring');

    this.subscription = NetInfo.addEventListener((netInfo) => {
      const state = buildState(netInfo);
      log.debug('Network state changed', state);
      this.listeners.forEach((listener) => listener(state));
    });
  }

  /**
   * Stop monitoring.
   */
  stopMonitoring(): void {
    if (this.subscription) {
      this.subscription();
      this.subscription = null;
      log.info('Connectivity monitoring stopped');
    }
  }

  /**
   * Register a state change listener.
   * Returns an unsubscribe function.
   */
  addListener(listener: (state: ConnectivityState) => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  /**
   * Estimate network latency by timing a lightweight fetch.
   * Returns latency in ms, or null if offline.
   */
  async estimateLatency(url = 'https://www.google.com/generate_204'): Promise<number | null> {
    const state = await this.getState();
    if (!state.isOnline) return null;

    try {
      const start = Date.now();
      await fetch(url, { method: 'HEAD', cache: 'no-store' });
      return Date.now() - start;
    } catch {
      return null;
    }
  }

  /**
   * Check if currently on an expensive/metered connection.
   */
  async isExpensive(): Promise<boolean> {
    const state = await this.getState();
    return state.isExpensive;
  }
}

export const connectivityService = new ConnectivityService();
