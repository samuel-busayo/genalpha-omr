/**
 * GenAlpha OMR — Color Design Tokens
 *
 * Default palette uses GenAlpha brand burgundy (#570013).
 * At runtime, ThemeProvider replaces primary/secondary with
 * school-specific colours fetched from the tenant API.
 *
 * Architecture:
 *  - Never reference raw hex values in components.
 *  - Always use: colors.primary, colors.surface, etc.
 *  - School theming replaces only the override slots below.
 */

export const PALETTE = {
  // Brand
  genAlphaBurgundy: '#570013',
  genAlphaGold: '#795900',
  genAlphaWhite: '#ffffff',

  // Neutral
  neutral50: '#f8f9fa',
  neutral100: '#f3f4f5',
  neutral200: '#e7e8e9',
  neutral300: '#d9dadb',
  neutral400: '#c4c6c8',
  neutral500: '#8d9091',
  neutral600: '#5e6062',
  neutral700: '#3c3e3f',
  neutral800: '#282a2b',
  neutral900: '#191c1d',
  neutralBlack: '#000000',

  // Status
  successGreen: '#165132',
  successLight: '#b4f0c7',
  errorRed: '#ba1a1a',
  errorLight: '#ffdad6',
  warningAmber: '#7a5900',
  warningLight: '#ffdeab',
  infoBlue: '#004e87',
  infoLight: '#cce4ff',
} as const;

/** Semantic token set — the only colours components should use. */
export interface ColorTokens {
  // Primary (school-overridable)
  primary: string;
  primaryContainer: string;
  onPrimary: string;
  onPrimaryContainer: string;

  // Secondary (school-overridable)
  secondary: string;
  secondaryContainer: string;
  onSecondary: string;
  onSecondaryContainer: string;

  // Background & Surface
  background: string;
  onBackground: string;
  surface: string;
  onSurface: string;
  surfaceVariant: string;
  onSurfaceVariant: string;
  surfaceContainer: string;
  surfaceContainerLow: string;
  surfaceContainerHigh: string;
  inverseSurface: string;
  inverseOnSurface: string;

  // Outline
  outline: string;
  outlineVariant: string;

  // Status
  error: string;
  errorContainer: string;
  onError: string;
  onErrorContainer: string;
  success: string;
  successContainer: string;
  onSuccess: string;
  onSuccessContainer: string;
  warning: string;
  warningContainer: string;
  onWarning: string;
  onWarningContainer: string;
  // Info
  info: string;
  infoContainer: string;
  onInfo: string;
  onInfoContainer: string;

  // Confidence Levels
  confidenceHigh: string;
  confidenceMedium: string;
  confidenceLow: string;

  // Neutral Black
  neutralBlack: string;

  // Scrim / overlay
  scrim: string;
}

/** Default GenAlpha brand theme. Overridden at runtime per tenant. */
export const DEFAULT_COLORS: ColorTokens = {
  // Primary – GenAlpha burgundy
  primary: PALETTE.genAlphaBurgundy,
  primaryContainer: '#800020',
  onPrimary: PALETTE.genAlphaWhite,
  onPrimaryContainer: '#ffe0e4',

  // Secondary – gold
  secondary: PALETTE.genAlphaGold,
  secondaryContainer: '#ffbf00',
  onSecondary: PALETTE.genAlphaWhite,
  onSecondaryContainer: '#261900',

  // Background & surface
  background: PALETTE.neutral50,
  onBackground: PALETTE.neutral900,
  surface: PALETTE.genAlphaWhite,
  onSurface: PALETTE.neutral900,
  surfaceVariant: PALETTE.neutral100,
  onSurfaceVariant: '#584141',
  surfaceContainer: PALETTE.neutral100,
  surfaceContainerLow: '#f3f4f5',
  surfaceContainerHigh: PALETTE.neutral200,
  inverseSurface: '#2e3132',
  inverseOnSurface: '#f0f1f2',

  // Outline
  outline: '#8c7071',
  outlineVariant: '#e0bfbf',

  // Error
  error: PALETTE.errorRed,
  errorContainer: PALETTE.errorLight,
  onError: PALETTE.genAlphaWhite,
  onErrorContainer: '#410002',

  // Success
  success: PALETTE.successGreen,
  successContainer: PALETTE.successLight,
  onSuccess: PALETTE.genAlphaWhite,
  onSuccessContainer: '#002112',

  // Warning
  warning: PALETTE.warningAmber,
  warningContainer: PALETTE.warningLight,
  onWarning: PALETTE.genAlphaWhite,
  onWarningContainer: '#261900',

  // Info
  info: PALETTE.infoBlue,
  infoContainer: PALETTE.infoLight,
  onInfo: PALETTE.genAlphaWhite,
  onInfoContainer: '#001d34',

  // Confidence
  confidenceHigh: '#165132',   // Green
  confidenceMedium: '#7a5900', // Amber
  confidenceLow: '#ba1a1a',    // Red

  // Neutral Black
  neutralBlack: PALETTE.neutralBlack,

  // Overlay
  scrim: 'rgba(0,0,0,0.4)',
};
