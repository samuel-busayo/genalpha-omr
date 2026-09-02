import { create } from 'zustand';

import { permissionService } from '@/services/PermissionService';
import { logger } from '@/utils/logger';
import type { AppPermission, PermissionStatus } from '@/types/auth';

const log = logger.create('PermissionStore');

type PermissionMap = Record<AppPermission, PermissionStatus>;

interface PermissionState {
  permissions: PermissionMap;
  isInitialised: boolean;

  initialise: () => Promise<void>;
  check: (permission: AppPermission) => Promise<PermissionStatus>;
  request: (permission: AppPermission) => Promise<PermissionStatus>;
  openSettings: () => Promise<void>;
}

const DEFAULT_PERMISSIONS: PermissionMap = {
  camera: 'undetermined',
  mediaLibrary: 'undetermined',
  notifications: 'undetermined',
  biometric: 'undetermined',
};

export const usePermissionStore = create<PermissionState>((set) => ({
  permissions: { ...DEFAULT_PERMISSIONS },
  isInitialised: false,

  initialise: async () => {
    try {
      log.info('Checking all permissions');
      const permissions = await permissionService.checkAll();
      set({ permissions: permissions as PermissionMap, isInitialised: true });
      log.info('Permissions loaded', permissions);
    } catch (err) {
      log.error('Failed to initialise permission store', err);
      set({ isInitialised: true });
    }
  },

  check: async (permission) => {
    const status = await permissionService.check(permission);
    set((state) => ({
      permissions: { ...state.permissions, [permission]: status },
    }));
    return status;
  },

  request: async (permission) => {
    log.info(`Requesting permission: ${permission}`);
    const status = await permissionService.request(permission);
    set((state) => ({
      permissions: { ...state.permissions, [permission]: status },
    }));
    return status;
  },

  openSettings: async () => {
    await permissionService.openSettings();
  },
}));
