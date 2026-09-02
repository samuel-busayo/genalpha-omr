// ============================================================
// ShowToastCommand — Shows a feedback overlay
// ============================================================

import type { Command } from './Command';
import { useUIStore } from '@/store/uiStore';
import { eventBus, EVENT_TYPES } from '@/events';

interface ShowToastArgs {
  message: string;
  type?: 'success' | 'error' | 'info' | 'warning';
  duration?: number;
}

export class ShowToastCommand implements Command<void, ShowToastArgs> {
  async execute(args: ShowToastArgs): Promise<void> {
    const { message, type = 'info', duration = 3000 } = args;

    // Trigger overlay in store
    useUIStore.getState().showToast({ message, type, duration });

    // Broadcast toast event
    eventBus.publish(EVENT_TYPES.TOAST_SHOWN, { message, type });
  }
}
export const showToastCommand = new ShowToastCommand();
