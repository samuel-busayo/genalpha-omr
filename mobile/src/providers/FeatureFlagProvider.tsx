// ============================================================
// FeatureFlagProvider — Feature flag management
// ============================================================

import React, { createContext, useContext, useState, useEffect } from 'react';
import { secureStorage } from '@/storage/secureStorage';

export interface FeatureFlags {
  aiVision: boolean;
  biometricLogin: boolean;
  offlineSync: boolean;
  darkTheme: boolean;
  advancedScanner: boolean;
  packageSharing: boolean;
}

const DEFAULT_FLAGS: FeatureFlags = {
  aiVision: false,
  biometricLogin: true,
  offlineSync: true,
  darkTheme: false,
  advancedScanner: false,
  packageSharing: false,
};

interface FeatureFlagContextValue {
  flags: FeatureFlags;
  toggleFlag: (flagName: keyof FeatureFlags) => Promise<void>;
  isLoading: boolean;
}

const FeatureFlagContext = createContext<FeatureFlagContextValue | null>(null);

export function FeatureFlagProvider({ children }: { children: React.ReactNode }) {
  const [flags, setFlags] = useState<FeatureFlags>(DEFAULT_FLAGS);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const storedFlagsStr = await secureStorage.getItem('settings.featureFlags');
        if (storedFlagsStr) {
          const parsed = JSON.parse(storedFlagsStr);
          setFlags({ ...DEFAULT_FLAGS, ...parsed });
        }
      } catch { /* use defaults */ }
      setIsLoading(false);
    })();
  }, []);

  const toggleFlag = async (flagName: keyof FeatureFlags) => {
    const updated = { ...flags, [flagName]: !flags[flagName] };
    setFlags(updated);
    await secureStorage.setItem('settings.featureFlags', JSON.stringify(updated));
  };

  return (
    <FeatureFlagContext.Provider value={{ flags, toggleFlag, isLoading }}>
      {children}
    </FeatureFlagContext.Provider>
  );
}

export function useFeatureFlags() {
  const ctx = useContext(FeatureFlagContext);
  if (!ctx) {
    throw new Error('useFeatureFlags must be used within FeatureFlagProvider');
  }
  return ctx;
}
