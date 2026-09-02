import { getDatabase } from '../client';
import { logger } from '@/utils/logger';

const log = logger.create('BaseRepository');

/**
 * Abstract base class for all SQLite repositories.
 * Provides typed query helpers and a shared database instance.
 *
 * Usage:
 *   class PackageRepository extends BaseRepository {
 *     async findById(id: string) {
 *       return this.queryFirst<PackageRow>(
 *         'SELECT * FROM packages WHERE id = ?',
 *         [id]
 *       );
 *     }
 *   }
 */
export abstract class BaseRepository {
  protected get db() {
    return getDatabase();
  }

  /** Execute a query returning no rows */
  protected async execute(sql: string, params: unknown[] = []): Promise<void> {
    log.debug(`execute: ${sql.substring(0, 80)}`);
    await this.db.runAsync(sql, params);
  }

  /** Execute a query returning a single row, or null */
  protected async queryFirst<T>(sql: string, params: unknown[] = []): Promise<T | null> {
    log.debug(`queryFirst: ${sql.substring(0, 80)}`);
    return (this.db as any).getFirstAsync(sql, params) as Promise<T | null>;
  }

  /** Execute a query returning all rows */
  protected async queryAll<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    log.debug(`queryAll: ${sql.substring(0, 80)}`);
    return (this.db as any).getAllAsync(sql, params) as Promise<T[]>;
  }

  /** Execute multiple statements in a single transaction */
  protected async transaction(fn: () => Promise<void>): Promise<void> {
    await this.db.withTransactionAsync(fn);
  }
}
