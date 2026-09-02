// ============================================================
// TenantIsolation.test.ts — Multi-tenant data boundary security tests
// ============================================================

import { secureStorage } from '@/storage/secureStorage';
import * as SecureStore from 'expo-secure-store';

const memoryStore = new Map<string, string>();

jest.spyOn(SecureStore, 'setItemAsync').mockImplementation(async (key, val) => {
  memoryStore.set(key, val);
});

jest.spyOn(SecureStore, 'getItemAsync').mockImplementation(async (key) => {
  return memoryStore.get(key) ?? null;
});

jest.spyOn(SecureStore, 'deleteItemAsync').mockImplementation(async (key) => {
  memoryStore.delete(key);
});

describe('Tenant Isolation & Cross-Boundary Security', () => {
  beforeEach(async () => {
    await secureStorage.clearAll();
  });

  it('stores and segregates tenant context securely', async () => {
    await secureStorage.setTenantId('tenant-school-A');
    await secureStorage.setTenantConfig({ schoolName: 'School A Academy' });

    const tenantId = await secureStorage.getTenantId();
    const config = await secureStorage.getTenantConfig<{ schoolName: string }>();

    expect(tenantId).toBe('tenant-school-A');
    expect(config?.schoolName).toBe('School A Academy');
  });

  it('purges all tenant context on logout via clearAll() preventing cross-tenant leakage', async () => {
    await secureStorage.setTenantId('tenant-school-A');
    await secureStorage.setTenantConfig({ schoolName: 'School A Academy' });

    // Simulate Logout
    await secureStorage.clearAll();

    const tenantId = await secureStorage.getTenantId();
    const config = await secureStorage.getTenantConfig();

    expect(tenantId).toBeNull();
    expect(config).toBeNull();
  });

  it('rejects cross-tenant data pollution when switching to Tenant B', async () => {
    // Tenant A session
    await secureStorage.setTenantId('tenant-school-A');
    await secureStorage.setTenantConfig({ schoolName: 'School A' });

    // Logout & Switch to Tenant B
    await secureStorage.clearAll();
    await secureStorage.setTenantId('tenant-school-B');
    await secureStorage.setTenantConfig({ schoolName: 'School B' });

    const currentTenant = await secureStorage.getTenantId();
    const currentConfig = await secureStorage.getTenantConfig<{ schoolName: string }>();

    expect(currentTenant).toBe('tenant-school-B');
    expect(currentConfig?.schoolName).toBe('School B');
    expect(currentConfig?.schoolName).not.toBe('School A');
  });
});
