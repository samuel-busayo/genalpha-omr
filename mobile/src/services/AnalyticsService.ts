// ============================================================
// AnalyticsService — Provider abstraction stub
// Architecture-ready; no implementation until Phase M5+
// ============================================================

import { logger } from '@/utils/logger';

const log = logger.create('AnalyticsService');

interface AnalyticsProperties {
  [key: string]: string | number | boolean | null | undefined;
}

class AnalyticsService {
  /**
   * Track a named event with optional properties.
   * Example: analytics.track('login_success', { method: 'email' })
   */
  track(event: string, properties?: AnalyticsProperties): void {
    log.debug('[Analytics] track', { event, properties });
    // TODO Phase M5+: integrate provider (Amplitude, Mixpanel, PostHog)
  }

  /**
   * Identify a user with traits.
   * Example: analytics.identify('user-123', { role: 'examiner' })
   */
  identify(userId: string, traits?: AnalyticsProperties): void {
    log.debug('[Analytics] identify', { userId, traits });
    // TODO Phase M5+: integrate provider
  }

  /**
   * Track a screen view.
   * Example: analytics.screen('LoginScreen')
   */
  screen(name: string, properties?: AnalyticsProperties): void {
    log.debug('[Analytics] screen', { name, properties });
    // TODO Phase M5+: integrate provider
  }

  /**
   * Track a custom lifecycle event.
   */
  event(name: string, data?: AnalyticsProperties): void {
    log.debug('[Analytics] event', { name, data });
    // TODO Phase M5+: integrate provider
  }

  /**
   * Reset analytics identity (on logout).
   */
  reset(): void {
    log.debug('[Analytics] reset');
    // TODO Phase M5+: call provider.reset()
  }
}

export const analyticsService = new AnalyticsService();
