/**
 * Spacing tokens — 4pt grid system.
 * Use SPACING.n to get multiples of 4px.
 */

export const SPACING = {
  0: 0,
  0.5: 2,
  1: 4,
  1.5: 6,
  2: 8,
  2.5: 10,
  3: 12,
  3.5: 14,
  4: 16,
  5: 20,
  6: 24,
  7: 28,
  8: 32,
  9: 36,
  10: 40,
  11: 44,
  12: 48,
  14: 56,
  16: 64,
  20: 80,
  24: 96,
  28: 112,
  32: 128,
} as const;

export type SpacingKey = keyof typeof SPACING;
export type SpacingValue = (typeof SPACING)[SpacingKey];

/** Page edge insets */
export const PAGE_INSETS = {
  horizontal: SPACING[4],
  vertical: SPACING[4],
  top: SPACING[6],
  bottom: SPACING[8],
} as const;

/** Standard component padding */
export const COMPONENT_PADDING = {
  button: { vertical: SPACING[3], horizontal: SPACING[6] },
  card: { vertical: SPACING[4], horizontal: SPACING[4] },
  input: { vertical: SPACING[3], horizontal: SPACING[4] },
  chip: { vertical: SPACING[1], horizontal: SPACING[3] },
  badge: { vertical: SPACING[0.5], horizontal: SPACING[2] },
} as const;
