import React, { createContext, useContext, useEffect, useState } from 'react';

import { initDatabase } from '@/database/client';
import { logger } from '@/utils/logger';

const log = logger.create('DatabaseProvider');

interface DatabaseContextValue {
  isReady: boolean;
}

const DatabaseContext = createContext<DatabaseContextValue | null>(null);

export function DatabaseProvider({ children }: { children: React.ReactNode }) {
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        await initDatabase();
      } catch (err) {
        log.error('Fatal: Database initialization failed', err);
      } finally {
        setIsReady(true);
      }
    })();
  }, []);

  return (
    <DatabaseContext.Provider value={{ isReady }}>
      {children}
    </DatabaseContext.Provider>
  );
}

export function useDatabase() {
  const ctx = useContext(DatabaseContext);
  if (!ctx) {
    throw new Error('useDatabase must be used within a DatabaseProvider');
  }
  return ctx;
}
