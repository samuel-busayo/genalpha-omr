/**
 * Motion / Animation tokens
 * Use these durations and easings with Reanimated.
 */

export const DURATION = {
  instant: 0,
  fastest: 100,
  fast: 150,
  normal: 250,
  slow: 350,
  slower: 500,
  slowest: 700,
} as const;

export type DurationKey = keyof typeof DURATION;

/** Easing curves as Bezier descriptors (for Reanimated withTiming) */
export const EASING = {
  /** Standard — most UI transitions */
  standard: { x1: 0.2, y1: 0.0, x2: 0.0, y2: 1.0 },
  /** Decelerate — elements entering the screen */
  decelerate: { x1: 0.0, y1: 0.0, x2: 0.2, y2: 1.0 },
  /** Accelerate — elements leaving the screen */
  accelerate: { x1: 0.4, y1: 0.0, x2: 1.0, y2: 1.0 },
  /** Linear */
  linear: { x1: 0.0, y1: 0.0, x2: 1.0, y2: 1.0 },
  /** Spring-like bounce */
  spring: { x1: 0.175, y1: 0.885, x2: 0.32, y2: 1.275 },
} as const;
