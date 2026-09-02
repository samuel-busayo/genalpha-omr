// ============================================================
// OpenScannerCommand — Launches camera viewfinder layouts
// ============================================================

import type { Command } from './Command';
import { router } from 'expo-router';
import { eventBus, EVENT_TYPES } from '@/events';

export class OpenScannerCommand implements Command<void, void> {
  async execute(): Promise<void> {
    // Navigate to camera router path
    router.push('/(app)/scanner');

    // Notify listeners
    eventBus.publish(EVENT_TYPES.DIALOG_OPENED, { dialogType: 'scanner' });
  }
}
export const openScannerCommand = new OpenScannerCommand();
