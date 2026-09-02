import { create } from 'zustand';
import { secureStorage } from '@/storage/secureStorage';

export interface AppSettings {
  themeMode: 'light' | 'dark' | 'system';
  language: 'en' | 'fr' | 'es';
  cameraQuality: 'low' | 'medium' | 'high';
  autoSync: boolean;
  autoFocus: boolean;
  confidenceThreshold: number; // 0.0 - 1.0 (defaults to 0.75)
}

interface SettingsState {
  settings: AppSettings;
  isInitialised: boolean;
  
  initialise: () => Promise<void>;
  updateSetting: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => Promise<void>;
}

const DEFAULT_SETTINGS: AppSettings = {
  themeMode: 'light',
  language: 'en',
  cameraQuality: 'high',
  autoSync: true,
  autoFocus: true,
  confidenceThreshold: 0.75,
};

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: DEFAULT_SETTINGS,
  isInitialised: false,

  initialise: async () => {
    if (get().isInitialised) return;
    try {
      const stored = await secureStorage.getItem('settings.config');
      if (stored) {
        set({ settings: { ...DEFAULT_SETTINGS, ...JSON.parse(stored) } });
      }
    } catch {
      // Use defaults if failed to parse/read
    } finally {
      set({ isInitialised: true });
    }
  },

  updateSetting: async (key, value) => {
    const nextSettings = { ...get().settings, [key]: value };
    set({ settings: nextSettings });
    try {
      await secureStorage.setItem('settings.config', JSON.stringify(nextSettings));
    } catch {
      // Non-fatal if settings persistence fails temporarily
    }
  },
}));
