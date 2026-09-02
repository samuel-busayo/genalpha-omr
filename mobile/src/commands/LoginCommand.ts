// ============================================================
// LoginCommand — Handles orchestrating the login sequence
// ============================================================

import type { Command } from './Command';
import { authenticationService } from '@/services/AuthenticationService';
import { useAuthStore } from '@/store/authStore';
import { useDeviceStore } from '@/store/deviceStore';
import { deviceRegistrationManager } from '@/features/device/DeviceRegistrationManager';
import { tenantService } from '@/services/TenantService';
import { eventBus, EVENT_TYPES } from '@/events';
import type { LoginMode, MarkerIdentity } from '@/types/auth';

interface LoginCommandArgs {
  email: string;
  password: string;
  mode?: LoginMode;
  markerIdentity?: MarkerIdentity;
}

export class LoginCommand implements Command<void, LoginCommandArgs> {
  async execute(args: LoginCommandArgs): Promise<void> {
    const { email, password, mode = 'teacher', markerIdentity } = args;

    // 1. Authenticate
    const { response, session } = await authenticationService.login(email, password, mode);

    // 2. Persist state
    await useAuthStore.getState().login(response.tokens.access_token, response.tokens.refresh_token, session);

    // 3. Resolve tenant if present
    if (session.tenantId) {
      const tenant = await tenantService.resolveWithFallback(session.tenantId);
      if (tenant) {
        useAuthStore.getState().setTenant(tenant);
      }
    }

    // 4. Save marker context
    if (mode === 'shared_marker' && markerIdentity) {
      useAuthStore.getState().setMarkerIdentity(markerIdentity);
    }

    // 5. Register device
    await useDeviceStore.getState().recordLogin();
    if (session.tenantId) {
      await deviceRegistrationManager.register(session.tenantId, session.id);
    }

    // 6. Broadcast event
    eventBus.publish(EVENT_TYPES.THEME_CHANGED, { tenantId: session.tenantId });
  }
}
export const loginCommand = new LoginCommand();
