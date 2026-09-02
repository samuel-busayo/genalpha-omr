import { eventBus } from '@/events/EventBus';
import { EVENT_TYPES } from '@/events/DomainEvent';

describe('EventBus & Commands Infrastructure', () => {
  beforeEach(() => {
    eventBus.clear();
  });

  it('subscribes and publishes events correctly', () => {
    const callback = jest.fn();
    const unsubscribe = eventBus.subscribe(EVENT_TYPES.THEME_CHANGED, callback);

    eventBus.publish(EVENT_TYPES.THEME_CHANGED, { tenantId: 'school-123' });

    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenCalledWith(
      expect.objectContaining({
        type: EVENT_TYPES.THEME_CHANGED,
        payload: { tenantId: 'school-123' },
      })
    );

    unsubscribe();
    eventBus.publish(EVENT_TYPES.THEME_CHANGED, { tenantId: 'school-456' });
    expect(callback).toHaveBeenCalledTimes(1);
  });
});
