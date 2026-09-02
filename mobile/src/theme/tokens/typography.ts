import { Platform } from 'react-native';

/**
 * Typography design tokens — 4pt type scale using Inter.
 * Never set fontSize, fontWeight, or lineHeight inline in components.
 */

export type FontWeight = '400' | '500' | '600' | '700' | '800';

export interface TypographyStyle {
  fontSize: number;
  fontWeight: FontWeight;
  lineHeight: number;
  letterSpacing?: number;
  fontFamily?: string;
}

/** Base font family — Inter on all platforms */
export const FONT_FAMILY = {
  regular: Platform.select({ ios: 'Inter-Regular', android: 'Inter-Regular', default: 'Inter' }),
  medium: Platform.select({ ios: 'Inter-Medium', android: 'Inter-Medium', default: 'Inter' }),
  semiBold: Platform.select({
    ios: 'Inter-SemiBold',
    android: 'Inter-SemiBold',
    default: 'Inter',
  }),
  bold: Platform.select({ ios: 'Inter-Bold', android: 'Inter-Bold', default: 'Inter' }),
  extraBold: Platform.select({
    ios: 'Inter-ExtraBold',
    android: 'Inter-ExtraBold',
    default: 'Inter',
  }),
} as const;

/** Type scale — Material Design 3 inspired */
export const TYPOGRAPHY = {
  // Display
  displayLarge: { fontSize: 57, fontWeight: '400', lineHeight: 64, letterSpacing: -0.25 },
  displayMedium: { fontSize: 45, fontWeight: '400', lineHeight: 52, letterSpacing: 0 },
  displaySmall: { fontSize: 36, fontWeight: '400', lineHeight: 44, letterSpacing: 0 },

  // Headline
  headlineLarge: { fontSize: 32, fontWeight: '700', lineHeight: 40, letterSpacing: 0 },
  headlineMedium: { fontSize: 28, fontWeight: '700', lineHeight: 36, letterSpacing: 0 },
  headlineSmall: { fontSize: 24, fontWeight: '600', lineHeight: 32, letterSpacing: 0 },

  // Title
  titleLarge: { fontSize: 22, fontWeight: '600', lineHeight: 28, letterSpacing: 0 },
  titleMedium: { fontSize: 18, fontWeight: '600', lineHeight: 24, letterSpacing: 0.15 },
  titleSmall: { fontSize: 14, fontWeight: '500', lineHeight: 20, letterSpacing: 0.1 },

  // Body
  bodyLarge: { fontSize: 16, fontWeight: '400', lineHeight: 24, letterSpacing: 0.15 },
  bodyMedium: { fontSize: 14, fontWeight: '400', lineHeight: 20, letterSpacing: 0.25 },
  bodySmall: { fontSize: 12, fontWeight: '400', lineHeight: 16, letterSpacing: 0.4 },

  // Label
  labelLarge: { fontSize: 14, fontWeight: '500', lineHeight: 20, letterSpacing: 0.1 },
  labelMedium: { fontSize: 12, fontWeight: '500', lineHeight: 16, letterSpacing: 0.5 },
  labelSmall: { fontSize: 11, fontWeight: '500', lineHeight: 16, letterSpacing: 0.5 },

  // Caption
  caption: { fontSize: 10, fontWeight: '400', lineHeight: 12, letterSpacing: 0.4 },
} as const satisfies Record<string, TypographyStyle>;

export type TypographyKey = keyof typeof TYPOGRAPHY;
