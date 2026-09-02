// ============================================================
// NavigateCommand — Unified UI navigation abstraction
// ============================================================

import type { Command } from './Command';
import { router } from 'expo-router';
import { eventBus, EVENT_TYPES } from '@/events';

export class NavigateCommand implements Command<void, string> {
  async execute(route: string): Promise<void> {
    router.push(route as any); // eslint-disable-line @typescript-eslint/no-explicit-any

    // Broadcast navigation changed event
    eventBus.publish(EVENT_TYPES.NAVIGATION_CHANGED, { destination: route });
  }
}
export const navigateCommand = new NavigateCommand();
