// ============================================================
// NotificationService — Push notification foundation stub
// Architecture-ready; full implementation in future phase
// ============================================================

import { logger } from '@/utils/logger';

const log = logger.create('NotificationService');

class NotificationService {
  /**
   * Request push notification permission.
   * Returns true if granted.
   */
  async requestPermission(): Promise<boolean> {
    log.debug('[Notifications] requestPermission (stub)');
    // TODO future phase: integrate expo-notifications
    return false;
  }

  /**
   * Get the device push notification token.
   * Returns null until notifications are integrated.
   */
  async getToken(): Promise<string | null> {
    log.debug('[Notifications] getToken (stub)');
    // TODO future phase: return Notifications.getExpoPushTokenAsync()
    return null;
  }

  /**
   * Register device push token with the backend.
   */
  async registerToken(token: string): Promise<void> {
    log.debug('[Notifications] registerToken (stub)', { token });
    // TODO future phase: POST to backend device endpoint
  }

  /**
   * Handle an incoming push notification payload.
   */
  handleNotification(payload: unknown): void {
    log.debug('[Notifications] handleNotification (stub)', payload);
    // TODO future phase: route to appropriate screen
  }
}

export const notificationService = new NotificationService();
