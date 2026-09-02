import { Platform } from 'react-native';

import { logger } from '@/utils/logger';

const log = logger.create('Database');

let db: ReturnType<typeof openDatabase> | null = null;

function openDatabase() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const SQLite = require('expo-sqlite');
  return SQLite.openDatabaseSync('genalpha_omr.db');
}

/**
 * Get (or lazily open) the SQLite database instance.
 * Returns a no-op stub on web.
 */
export function getDatabase() {
  if (Platform.OS === 'web') {
    // Web stub — all repository operations become no-ops
    return {
      execAsync: async () => {},
      runAsync: async () => ({ changes: 0, lastInsertRowId: 0 }),
      getFirstAsync: async () => null,
      getAllAsync: async () => [],
      withTransactionAsync: async (fn: () => Promise<void>) => fn(),
      closeAsync: async () => {},
    } as any; // eslint-disable-line @typescript-eslint/no-explicit-any
  }

  if (!db) {
    log.info('Opening SQLite database: genalpha_omr.db');
    db = openDatabase();
  }
  return db;
}

/**
 * Initialise the database:
 * - Enable WAL journal mode for concurrent read performance
 * - Enable foreign key enforcement
 * - Run migration runner
 *
 * Call once in the startup pipeline before any repository access.
 */
export async function initDatabase(): Promise<void> {
  if (Platform.OS === 'web') {
    log.info('Skipping SQLite init on web platform');
    return;
  }

  const database = getDatabase();

  log.info('Configuring SQLite (WAL mode, foreign keys)...');
  await database.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA synchronous = NORMAL;
  `);

  // Run migrations
  const { runMigrations } = await import('./migrations/runner');
  await runMigrations(database);

  log.info('Database initialisation complete');
}
