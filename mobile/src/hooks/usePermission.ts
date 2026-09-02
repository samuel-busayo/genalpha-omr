// ============================================================
// usePermission — Permission state and request hook
// ============================================================
import { usePermissionStore } from '@/store/permissionStore';
import type { AppPermission } from '@/types/auth';

export function usePermission(permission: AppPermission) {
  const { permissions, request, openSettings } = usePermissionStore();

  const status = permissions[permission] ?? 'undetermined';
  const isGranted = status === 'granted';
  const isDenied = status === 'denied';
  const isUndetermined = status === 'undetermined';

  return {
    status,
    isGranted,
    isDenied,
    isUndetermined,
    request: () => request(permission),
    openSettings,
  };
}
