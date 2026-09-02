// ============================================================
// useConnectivity — Reactive network state hook
// ============================================================
import { useConnectivityStore } from '@/store/connectivityStore';

export function useConnectivity() {
  const { isOnline, networkType, isExpensive, isRoaming, latencyMs } = useConnectivityStore();

  const isWifi = networkType === 'wifi';
  const isCellular = networkType === 'cellular';
  const isWeak = !isOnline || (latencyMs !== null && latencyMs > 1000);

  return {
    isOnline,
    networkType,
    isExpensive,
    isRoaming,
    latencyMs,
    isWifi,
    isCellular,
    isWeak,
    isOffline: !isOnline,
  };
}
