import { sessionService } from '@/services/SessionService';
import { secureStorage } from '@/storage/secureStorage';
import type { UserSession } from '@/types/auth';

describe('SessionService', () => {
  const mockSession: UserSession = {
    id: 'user-123',
    email: 'samuel@school.edu',
    fullName: 'Samuel B.',
    role: 'examiner',
    tenantId: 'tenant-456',
    permissions: [],
    loginMode: 'teacher',
    tokenExpiresAt: Date.now() + 3600 * 1000,
    loginAt: Date.now(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Session Restore', () => {
    it('should restore session successfully when all credentials exist', async () => {
      const spyGetItem = jest.spyOn(secureStorage, 'getItem').mockImplementation((key) => {
        if (key === 'session.user') return Promise.resolve(JSON.stringify(mockSession));
        return Promise.resolve(null);
      });
      const spyGetAccessToken = jest.spyOn(secureStorage, 'getAccessToken').mockResolvedValueOnce('access-token');
      const spyGetRefreshToken = jest.spyOn(secureStorage, 'getRefreshToken').mockResolvedValueOnce('refresh-token');

      const restored = await sessionService.restore();

      expect(restored).not.toBeNull();
      expect(restored?.id).toBe(mockSession.id);
      expect(spyGetItem).toHaveBeenCalledWith('session.user');
      expect(spyGetAccessToken).toHaveBeenCalled();
      expect(spyGetRefreshToken).toHaveBeenCalled();
    });

    it('should return null when session profile is missing', async () => {
      jest.spyOn(secureStorage, 'getItem').mockResolvedValueOnce(null);
      jest.spyOn(secureStorage, 'getAccessToken').mockResolvedValueOnce('access-token');
      jest.spyOn(secureStorage, 'getRefreshToken').mockResolvedValueOnce('refresh-token');

      const restored = await sessionService.restore();
      expect(restored).toBeNull();
    });
  });

  describe('Offline Capability', () => {
    it('should identify session as offline capable when profile and refresh token exist', async () => {
      jest.spyOn(secureStorage, 'getItem').mockResolvedValueOnce(JSON.stringify(mockSession));
      jest.spyOn(secureStorage, 'getRefreshToken').mockResolvedValueOnce('refresh-token');

      const isCapable = await sessionService.isOfflineCapable();
      expect(isCapable).toBe(true);
    });

    it('should return false if refresh token is missing', async () => {
      jest.spyOn(secureStorage, 'getItem').mockResolvedValueOnce(JSON.stringify(mockSession));
      jest.spyOn(secureStorage, 'getRefreshToken').mockResolvedValueOnce(null);

      const isCapable = await sessionService.isOfflineCapable();
      expect(isCapable).toBe(false);
    });
  });
});
