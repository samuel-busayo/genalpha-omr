/**
 * Theme System — Unified re-export
 *
 * Import everything from here:
 *   import { SPACING, TYPOGRAPHY, RADIUS, DEFAULT_COLORS } from '@/theme';
 */

export { DEFAULT_COLORS, PALETTE } from './tokens/colors';
export type { ColorTokens } from './tokens/colors';

export { TYPOGRAPHY, FONT_FAMILY } from './tokens/typography';
export type { TypographyStyle, TypographyKey, FontWeight } from './tokens/typography';

export { SPACING, PAGE_INSETS, COMPONENT_PADDING } from './tokens/spacing';
export type { SpacingKey, SpacingValue } from './tokens/spacing';

export { RADIUS } from './tokens/radius';
export type { RadiusKey } from './tokens/radius';

export { ELEVATION, getElevation } from './tokens/elevation';
export type { ElevationLevel, ShadowStyle } from './tokens/elevation';

export { DURATION, EASING } from './tokens/motion';
export type { DurationKey } from './tokens/motion';

export { OPACITY } from './tokens/opacity';

export { Z_INDEX } from './tokens/zIndex';
export type { ZIndexKey } from './tokens/zIndex';

export { ICON_SIZE } from './tokens/icons';
export type { IconSizeKey } from './tokens/icons';
