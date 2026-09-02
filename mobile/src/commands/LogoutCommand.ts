// ============================================================
// LogoutCommand — Handles logout logic
// ============================================================

import type { Command } from './Command';
import { authenticationService } from '@/services/AuthenticationService';
import { useAuthStore } from '@/store/authStore';
import { sessionService } from '@/services/SessionService';
import { tenantService } from '@/services/TenantService';

export class LogoutCommand implements Command<void, void> {
  async execute(): Promise<void> {
    const { refreshToken } = useAuthStore.getState();

    // 1. Revoke remote tokens
    if (refreshToken) {
      try {
        await authenticationService.logout(refreshToken);
      } catch { /* ignore and proceed with local cleanup */ }
    }

    // 2. Clear local storage
    await useAuthStore.getState().logout();
    await sessionService.clearSession();
    await tenantService.clearConfig();
  }
}
export const logoutCommand = new LogoutCommand();
