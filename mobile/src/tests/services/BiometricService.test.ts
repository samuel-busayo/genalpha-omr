import { biometricService } from '@/services/BiometricService';
import * as LocalAuthentication from 'expo-local-authentication';

describe('BiometricService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Capability Checking', () => {
    it('should correctly report available and enrolled biometrics', async () => {
      const mockHasHardware = LocalAuthentication.hasHardwareAsync as jest.Mock;
      const mockIsEnrolled = LocalAuthentication.isEnrolledAsync as jest.Mock;
      const mockTypes = LocalAuthentication.supportedAuthenticationTypesAsync as jest.Mock;

      mockHasHardware.mockResolvedValueOnce(true);
      mockIsEnrolled.mockResolvedValueOnce(true);
      mockTypes.mockResolvedValueOnce([
        LocalAuthentication.AuthenticationType.FINGERPRINT,
        LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION,
      ]);

      const cap = await biometricService.getCapability();

      expect(cap.isAvailable).toBe(true);
      expect(cap.isEnrolled).toBe(true);
      expect(cap.supportedTypes).toContain('fingerprint');
      expect(cap.supportedTypes).toContain('facial_recognition');
    });

    it('should gracefully degrade if hardware is not present', async () => {
      const mockHasHardware = LocalAuthentication.hasHardwareAsync as jest.Mock;
      mockHasHardware.mockResolvedValueOnce(false);

      const cap = await biometricService.getCapability();

      expect(cap.isAvailable).toBe(false);
      expect(cap.isEnrolled).toBe(false);
      expect(cap.supportedTypes).toHaveLength(0);
    });
  });

  describe('Authentication Prompts', () => {
    it('should return true on successful prompt', async () => {
      const mockAuth = LocalAuthentication.authenticateAsync as jest.Mock;
      mockAuth.mockResolvedValueOnce({ success: true });

      const success = await biometricService.authenticate('Test prompt');

      expect(success).toBe(true);
      expect(mockAuth).toHaveBeenCalledWith(
        expect.objectContaining({
          promptMessage: 'Test prompt',
        }),
      );
    });

    it('should return false on failed prompt', async () => {
      const mockAuth = LocalAuthentication.authenticateAsync as jest.Mock;
      mockAuth.mockResolvedValueOnce({ success: false, error: 'unknown' });

      const success = await biometricService.authenticate('Test prompt');

      expect(success).toBe(false);
    });
  });
});
