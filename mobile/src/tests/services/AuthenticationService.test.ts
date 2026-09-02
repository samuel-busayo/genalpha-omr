import { authenticationService, decodeTokenExpiry, isTokenExpired } from '@/services/AuthenticationService';
import { secureStorage } from '@/storage/secureStorage';
import { apiClient } from '@/services/api/client';

jest.mock('@/services/api/client', () => ({
  apiClient: {
    post: jest.fn(),
    get: jest.fn(),
  },
}));

describe('AuthenticationService', () => {
  const mockAccessToken = 'header.eyJleHAiOjE3MDAwMDAwMDB9.signature'; // exp = 1700000000 -> 2023-11-14T22:13:20.000Z
  const mockRefreshToken = 'mock-refresh-token';
  const mockUser = {
    id: 'user-uuid-123',
    full_name: 'Samuel B.',
    email: 'samuel@school.edu',
    role: 'examiner',
    tenant_id: 'tenant-uuid-456',
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('JWT Expiry Decoding', () => {
    it('should extract correct expiry time from JWT payload', () => {
      const exp = decodeTokenExpiry(mockAccessToken);
      expect(exp).toBe(1700000000 * 1000);
    });

    it('should return null for invalid token format', () => {
      expect(decodeTokenExpiry('invalid-token')).toBeNull();
    });

    it('should identify expired token correctly', () => {
      // Past time
      const expiredToken = `header.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) - 60 }))}.signature`;
      expect(isTokenExpired(expiredToken)).toBe(true);

      // Future time
      const validToken = `header.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }))}.signature`;
      expect(isTokenExpired(validToken)).toBe(false);
    });
  });

  describe('Login Flow', () => {
    it('should call backend login API and persist credentials', async () => {
      const mockPost = apiClient.post as jest.Mock;
      mockPost.mockResolvedValueOnce({
        data: {
          user: mockUser,
          tokens: {
            access_token: mockAccessToken,
            refresh_token: mockRefreshToken,
            token_type: 'Bearer',
            expires_in: 3600,
          },
        },
      });

      const spySetAccessToken = jest.spyOn(secureStorage, 'setAccessToken');
      const spySetRefreshToken = jest.spyOn(secureStorage, 'setRefreshToken');

      const result = await authenticationService.login('samuel@school.edu', 'password123', 'teacher');

      expect(mockPost).toHaveBeenCalledWith('/api/v1/auth/login', {
        email: 'samuel@school.edu',
        password: 'password123',
      });
      expect(spySetAccessToken).toHaveBeenCalledWith(mockAccessToken);
      expect(spySetRefreshToken).toHaveBeenCalledWith(mockRefreshToken);
      expect(result.session.id).toBe(mockUser.id);
      expect(result.session.loginMode).toBe('teacher');
    });

    it('should propagate API errors', async () => {
      const mockPost = apiClient.post as jest.Mock;
      mockPost.mockRejectedValueOnce(new Error('Invalid credentials'));

      await expect(
        authenticationService.login('samuel@school.edu', 'wrong-pass'),
      ).rejects.toThrow('Invalid credentials');
    });
  });

  describe('Logout Flow', () => {
    it('should call server logout API and clear local cache', async () => {
      const mockPost = apiClient.post as jest.Mock;
      mockPost.mockResolvedValueOnce({});

      await authenticationService.logout(mockRefreshToken);

      expect(mockPost).toHaveBeenCalledWith('/api/v1/auth/logout', {
        refresh_token: mockRefreshToken,
      });
    });
  });
});
