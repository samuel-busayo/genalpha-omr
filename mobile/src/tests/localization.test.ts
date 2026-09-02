import { t, setLocale, getLocale } from '../localization';

describe('Localization Engine', () => {
  beforeEach(() => {
    setLocale('en');
  });

  test('should return translation values from paths', () => {
    expect(t('common.confirm')).toBe('Confirm');
    expect(t('auth.title')).toBe('Examiner Portal');
  });

  test('should fallback to raw keyPath if missing', () => {
    expect(t('invalid.key.path')).toBe('invalid.key.path');
  });

  test('should correctly replace variables', () => {
    expect(t('dashboard.welcome', { name: 'Samuel' })).toBe('Welcome back, Samuel');
  });

  test('should track current locale', () => {
    expect(getLocale()).toBe('en');
  });
});
