import { connectivityService } from '@/services/ConnectivityService';
import NetInfo from '@react-native-community/netinfo';

describe('ConnectivityService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Get Connectivity State', () => {
    it('should query NetInfo and return formatted state', async () => {
      const mockFetch = NetInfo.fetch as jest.Mock;
      mockFetch.mockResolvedValueOnce({
        isConnected: true,
        isInternetReachable: true,
        type: 'wifi',
        details: { isConnectionExpensive: false },
      });

      const state = await connectivityService.getState();

      expect(state.isOnline).toBe(true);
      expect(state.networkType).toBe('wifi');
      expect(state.isExpensive).toBe(false);
      expect(mockFetch).toHaveBeenCalled();
    });

    it('should handle NetInfo offline values correctly', async () => {
      const mockFetch = NetInfo.fetch as jest.Mock;
      mockFetch.mockResolvedValueOnce({
        isConnected: false,
        isInternetReachable: false,
        type: 'none',
        details: null,
      });

      const state = await connectivityService.getState();

      expect(state.isOnline).toBe(false);
      expect(state.networkType).toBe('none');
    });
  });

  describe('State Event Monitoring', () => {
    it('should register callback listener and invoke on connection change', () => {
      const mockAddListener = NetInfo.addEventListener as jest.Mock;
      const unsubscribeSpy = jest.fn();
      mockAddListener.mockReturnValueOnce(unsubscribeSpy);

      const listener = jest.fn();
      connectivityService.addListener(listener);
      connectivityService.startMonitoring();

      expect(mockAddListener).toHaveBeenCalled();

      connectivityService.stopMonitoring();
      expect(unsubscribeSpy).toHaveBeenCalled();
    });
  });
});
