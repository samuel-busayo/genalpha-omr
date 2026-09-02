// useBiometric, useConnectivity, useSession, usePermission hooks

// ============================================================
// useBiometric
// ============================================================
import { useBiometricStore } from '@/store/biometricStore';

export function useBiometric() {
  const { capability, isEnabled, isAuthenticating, authenticate, setEnabled } = useBiometricStore();
  return {
    isAvailable: capability.isAvailable,
    isEnrolled: capability.isEnrolled,
    supportedTypes: capability.supportedTypes,
    isEnabled,
    isAuthenticating,
    authenticate,
    setEnabled,
  };
}
