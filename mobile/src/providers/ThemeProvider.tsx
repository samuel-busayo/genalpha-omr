import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

import { DEFAULT_COLORS } from '@/theme';
import type { ColorTokens } from '@/theme';
import { logger } from '@/utils/logger';
import { secureStorage } from '@/storage/secureStorage';

const log = logger.create('ThemeProvider');

// ─── Storage keys ────────────────────────────────────────────────────────────
const THEME_STORAGE_KEYS = {
  primary: 'theme.primary',
  primaryContainer: 'theme.primaryContainer',
  secondary: 'theme.secondary',
  secondaryContainer: 'theme.secondaryContainer',
  schoolName: 'theme.schoolName',
  logoUrl: 'theme.logoUrl',
} as const;

// ─── Context shape ────────────────────────────────────────────────────────────
export interface SchoolTheme {
  primary: string;
  primaryContainer: string;
  secondary: string;
  secondaryContainer: string;
  schoolName: string;
  logoUrl: string | null;
}

export interface ThemeContextValue {
  /** The current resolved color tokens — always complete */
  colors: ColorTokens;
  /** School name — null until authenticated with a school */
  schoolName: string | null;
  /** School logo URL — null until authenticated */
  logoUrl: string | null;
  /** Apply school-specific branding after tenant API response */
  applySchoolTheme: (theme: SchoolTheme) => Promise<void>;
  /** Reset to GenAlpha default colours on logout */
  clearSchoolTheme: () => Promise<void>;
  /** Whether the theme has been initialised from storage */
  isReady: boolean;
  /** Accessibility high contrast mode */
  highContrast: boolean;
  setHighContrast: (enabled: boolean) => Promise<void>;
  /** Accessibility reduced motion mode */
  reducedMotion: boolean;
  setReducedMotion: (enabled: boolean) => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function applyHighContrast(colors: ColorTokens): ColorTokens {
  return {
    ...colors,
    background: '#ffffff',
    surface: '#ffffff',
    onBackground: '#000000',
    onSurface: '#000000',
    onSurfaceVariant: '#000000',
    outline: '#000000',
    outlineVariant: '#000000',
    primary: '#30000b',
    onPrimary: '#ffffff',
    secondary: '#4d3900',
    onSecondary: '#ffffff',
  };
}

// ─── Provider ────────────────────────────────────────────────────────────────
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [baseColors, setBaseColors] = useState<ColorTokens>(DEFAULT_COLORS);
  const [schoolName, setSchoolName] = useState<string | null>(null);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [highContrast, setHighContrastState] = useState(false);
  const [reducedMotion, setReducedMotionState] = useState(false);
  const [isReady, setIsReady] = useState(false);

  const colors = highContrast ? applyHighContrast(baseColors) : baseColors;

  /** Restore persisted school theme on startup */
  useEffect(() => {
    (async () => {
      try {
        const [primary, secondary, name, logo, hc, rm] = await Promise.all([
          secureStorage.getItem(THEME_STORAGE_KEYS.primary),
          secureStorage.getItem(THEME_STORAGE_KEYS.secondary),
          secureStorage.getItem(THEME_STORAGE_KEYS.schoolName),
          secureStorage.getItem(THEME_STORAGE_KEYS.logoUrl),
          secureStorage.getItem('theme.highContrast'),
          secureStorage.getItem('theme.reducedMotion'),
        ]);

        if (primary && secondary) {
          log.info('Restoring school theme from storage');
          setBaseColors({
            ...DEFAULT_COLORS,
            primary,
            primaryContainer: (await secureStorage.getItem(THEME_STORAGE_KEYS.primaryContainer)) ?? primary,
            onPrimary: '#ffffff',
            secondary,
            secondaryContainer: (await secureStorage.getItem(THEME_STORAGE_KEYS.secondaryContainer)) ?? secondary,
            onSecondary: '#ffffff',
          });
          setSchoolName(name);
          setLogoUrl(logo);
        }

        if (hc === 'true') setHighContrastState(true);
        if (rm === 'true') setReducedMotionState(true);
      } catch (err) {
        log.warn('Failed to restore theme from storage, using defaults', err);
      } finally {
        setIsReady(true);
      }
    })();
  }, []);

  const applySchoolTheme = useCallback(async (theme: SchoolTheme) => {
    log.info('Applying school theme', { school: theme.schoolName });

    setBaseColors({
      ...DEFAULT_COLORS,
      primary: theme.primary,
      primaryContainer: theme.primaryContainer,
      onPrimary: '#ffffff',
      secondary: theme.secondary,
      secondaryContainer: theme.secondaryContainer,
      onSecondary: '#ffffff',
    });
    setSchoolName(theme.schoolName);
    setLogoUrl(theme.logoUrl);

    // Persist for next startup
    await Promise.all([
      secureStorage.setItem(THEME_STORAGE_KEYS.primary, theme.primary),
      secureStorage.setItem(THEME_STORAGE_KEYS.primaryContainer, theme.primaryContainer),
      secureStorage.setItem(THEME_STORAGE_KEYS.secondary, theme.secondary),
      secureStorage.setItem(THEME_STORAGE_KEYS.secondaryContainer, theme.secondaryContainer),
      secureStorage.setItem(THEME_STORAGE_KEYS.schoolName, theme.schoolName),
      theme.logoUrl
        ? secureStorage.setItem(THEME_STORAGE_KEYS.logoUrl, theme.logoUrl)
        : secureStorage.removeItem(THEME_STORAGE_KEYS.logoUrl),
    ]);
  }, []);

  const clearSchoolTheme = useCallback(async () => {
    log.info('Clearing school theme, reverting to GenAlpha defaults');

    setBaseColors(DEFAULT_COLORS);
    setSchoolName(null);
    setLogoUrl(null);

    await Promise.all(
      Object.values(THEME_STORAGE_KEYS).map((key) => secureStorage.removeItem(key)),
    );
  }, []);

  const setHighContrast = useCallback(async (enabled: boolean) => {
    setHighContrastState(enabled);
    await secureStorage.setItem('theme.highContrast', String(enabled));
  }, []);

  const setReducedMotion = useCallback(async (enabled: boolean) => {
    setReducedMotionState(enabled);
    await secureStorage.setItem('theme.reducedMotion', String(enabled));
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        colors,
        schoolName,
        logoUrl,
        applySchoolTheme,
        clearSchoolTheme,
        isReady,
        highContrast,
        setHighContrast,
        reducedMotion,
        setReducedMotion,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

// ─── Hook ─────────────────────────────────────────────────────────────────────
export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme() must be used inside <ThemeProvider>');
  }
  return ctx;
}
