import { logger } from '@/utils/logger';

import { MIGRATIONS } from './index';

const log = logger.create('MigrationRunner');

/**
 * Migration runner — tracks applied migrations in a `_migrations` meta-table.
 * Each migration is an object with:
 *   id:   unique, monotonically increasing integer
 *   name: human-readable description
 *   up:   SQL string to apply
 *
 * Migrations are idempotent and run in order.
 * Already-applied migrations are skipped based on their id.
 */
export async function runMigrations(db: any): Promise<void> { // eslint-disable-line @typescript-eslint/no-explicit-any
  log.info('Running database migrations...');

  // Create the migration tracking table
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS _migrations (
      id      INTEGER PRIMARY KEY,
      name    TEXT    NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  // Load already-applied migration IDs
  const applied = (await db.getAllAsync(
    'SELECT id FROM _migrations ORDER BY id ASC',
  )) as Array<{ id: number }>;
  const appliedIds = new Set(applied.map((r: { id: number }) => r.id));

  let count = 0;
  for (const migration of MIGRATIONS) {
    if (appliedIds.has(migration.id)) {
      log.debug(`Skipping migration ${migration.id}: ${migration.name}`);
      continue;
    }

    log.info(`Applying migration ${migration.id}: ${migration.name}`);
    try {
      await db.withTransactionAsync(async () => {
        await db.execAsync(migration.up);
        await db.runAsync(
          'INSERT INTO _migrations (id, name, applied_at) VALUES (?, ?, ?)',
          [migration.id, migration.name, new Date().toISOString()],
        );
      });
      count++;
      log.info(`✓ Migration ${migration.id} applied`);
    } catch (err) {
      log.error(`✗ Migration ${migration.id} FAILED`, err);
      throw err;
    }
  }

  if (count === 0) {
    log.info('Database schema is up to date (no new migrations)');
  } else {
    log.info(`Applied ${count} migration(s) successfully`);
  }
}
