// ============================================================
// EventBus — Loose-coupled pub-sub manager
// ============================================================

import { logger } from '@/utils/logger';
import type { DomainEvent } from './DomainEvent';

const log = logger.create('EventBus');

type Callback = (event: DomainEvent<any>) => void; // eslint-disable-line @typescript-eslint/no-explicit-any

class EventBus {
  private subscriptions = new Map<string, Set<Callback>>();

  /**
   * Subscribe to a specific event type.
   * Returns an unsubscribe function.
   */
  subscribe(type: string, callback: Callback): () => void {
    let set = this.subscriptions.get(type);
    if (!set) {
      set = new Set();
      this.subscriptions.set(type, set);
    }
    set.add(callback);

    return () => {
      set.delete(callback);
      if (set.size === 0) {
        this.subscriptions.delete(type);
      }
    };
  }

  /**
   * Broadcast an event to all active subscribers.
   */
  publish<T>(type: string, payload: T): void {
    const event: DomainEvent<T> = {
      type,
      payload,
      timestamp: Date.now(),
    };

    const subscribers = this.subscriptions.get(type);
    log.debug(`Publish event: ${type}`, payload);

    if (subscribers) {
      subscribers.forEach((callback) => {
        try {
          callback(event);
        } catch (err) {
          log.error(`Error in event callback for ${type}`, err);
        }
      });
    }
  }

  /**
   * Remove all subscriptions (useful for resets/logout).
   */
  clear(): void {
    this.subscriptions.clear();
    log.info('All subscriptions cleared');
  }
}

export const eventBus = new EventBus();
export default eventBus;
