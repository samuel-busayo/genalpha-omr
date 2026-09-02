import { deviceService } from '@/services/DeviceService';
import { secureStorage } from '@/storage/secureStorage';

describe('DeviceIdentity', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Device Identity Generation', () => {
    it('should generate and persist device identity if not exists', async () => {
      const spyGetMetadata = jest.spyOn(secureStorage, 'getDeviceMetadata').mockResolvedValueOnce(null);
      const spySetMetadata = jest.spyOn(secureStorage, 'setDeviceMetadata').mockResolvedValue(Promise.resolve());
      const spySetUuid = jest.spyOn(secureStorage, 'setDeviceUuid').mockResolvedValue(Promise.resolve());

      const identity = await deviceService.getOrCreateIdentity();

      expect(spyGetMetadata).toHaveBeenCalled();
      expect(spySetUuid).toHaveBeenCalledWith('mock-uuid-1234-5678');
      expect(spySetMetadata).toHaveBeenCalledWith(
        expect.objectContaining({
          uuid: 'mock-uuid-1234-5678',
          model: 'Mock Device',
          manufacturer: 'Mock Manufacturer',
        }),
      );
      expect(identity.uuid).toBe('mock-uuid-1234-5678');
    });

    it('should return existing identity without regenerating if found in storage', async () => {
      const existingIdentity = {
        uuid: 'existing-uuid-9999',
        fingerprint: 'existing-fp',
        model: 'Existing Model',
        manufacturer: 'Existing Mfr',
        os: 'android' as const,
        os_version: '11',
        app_version: '1.0.0',
        build_number: '1',
        screen_width: 1080,
        screen_height: 1920,
        timezone: 'GMT',
        locale: 'en-GB',
        installed_at: Date.now(),
        first_login_at: null,
        last_login_at: null,
        last_sync_at: null,
      };

      const spyGetMetadata = jest.spyOn(secureStorage, 'getDeviceMetadata').mockResolvedValueOnce(existingIdentity);
      const spySetMetadata = jest.spyOn(secureStorage, 'setDeviceMetadata');

      const identity = await deviceService.getOrCreateIdentity();

      expect(spyGetMetadata).toHaveBeenCalled();
      expect(spySetMetadata).not.toHaveBeenCalled();
      expect(identity.uuid).toBe('existing-uuid-9999');
    });
  });

  describe('Registration Payload Building', () => {
    it('should build a valid registration payload structure', async () => {
      const existingIdentity = {
        uuid: 'uuid-123',
        fingerprint: 'fingerprint-456',
        model: 'Pixel 6',
        manufacturer: 'Google',
        os: 'android' as const,
        os_version: '12',
        app_version: '1.0.0',
        build_number: '1',
        screen_width: 1080,
        screen_height: 1920,
        timezone: 'GMT',
        locale: 'en-GB',
        installed_at: Date.now(),
        first_login_at: null,
        last_login_at: null,
        last_sync_at: null,
      };

      jest.spyOn(secureStorage, 'getDeviceMetadata').mockResolvedValueOnce(existingIdentity);

      const payload = await deviceService.buildRegistrationPayload('tenant-abc', 'user-xyz');

      expect(payload).toEqual({
        device_uuid: 'uuid-123',
        fingerprint: 'fingerprint-456',
        model: 'Pixel 6',
        manufacturer: 'Google',
        os: 'android',
        os_version: '12',
        app_version: '1.0.0',
        tenant_id: 'tenant-abc',
        user_id: 'user-xyz',
      });
    });
  });
});
