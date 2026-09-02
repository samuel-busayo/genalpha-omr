import { en } from './en';

type Locale = 'en';

let currentLocale: Locale = 'en';

/**
 * Localization helper for accessing key-value translation tokens.
 * Currently defaults to English (en). Future locales map here.
 *
 * Usage:
 *   t('auth.title')
 */
export function t(keyPath: string, replacements?: Record<string, string>): string {
  const keys = keyPath.split('.');
  let current: any = en; // eslint-disable-line @typescript-eslint/no-explicit-any

  for (const key of keys) {
    if (current && typeof current === 'object' && key in current) {
      current = current[key];
    } else {
      return keyPath; // Fallback to raw key string if not found
    }
  }

  if (typeof current !== 'string') {
    return keyPath;
  }

  let result = current;
  if (replacements) {
    Object.entries(replacements).forEach(([key, value]) => {
      result = result.replace(`{${key}}`, value);
    });
  }

  return result;
}

export function setLocale(locale: Locale): void {
  currentLocale = locale;
}

export function getLocale(): Locale {
  return currentLocale;
}
