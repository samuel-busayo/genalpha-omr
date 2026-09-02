// ============================================================
// SessionRepository — SQLite session audit log
// Tracks session history for forensic and debug purposes
// ============================================================

import * as Crypto from 'expo-crypto';
import { BaseRepository } from './BaseRepository';
import { logger } from '@/utils/logger';

const log = logger.create('SessionRepository');

type SessionEvent =
  | 'login'
  | 'logout'
  | 'token_refresh'
  | 'session_expired'
  | 'offline_login'
  | 'biometric_auth'
  | 'session_restore';

interface SessionLogRow {
  id: string;
  event: SessionEvent;
  user_id: string | null;
  details: string | null;
  created_at: number;
}

export class SessionRepository extends BaseRepository {
  /**
   * Log a session lifecycle event.
   */
  async logEvent(
    event: SessionEvent,
    userId: string | null = null,
    details: Record<string, unknown> | null = null,
  ): Promise<void> {
    const id = await Crypto.randomUUID();
    await this.execute(
      `INSERT INTO login_audit_log (id, event, user_id, details, created_at)
       VALUES (?, ?, ?, ?, ?)`,
      [id, event, userId, details ? JSON.stringify(details) : null, Date.now()],
    );
    log.debug('Session event logged', { event, userId });
  }

  /**
   * Get the full session history (most recent first).
   */
  async getHistory(limit = 100): Promise<SessionLogRow[]> {
    return this.queryAll<SessionLogRow>(
      'SELECT * FROM login_audit_log ORDER BY created_at DESC LIMIT ?',
      [limit],
    );
  }

  /**
   * Get events for a specific user.
   */
  async getUserHistory(userId: string, limit = 20): Promise<SessionLogRow[]> {
    return this.queryAll<SessionLogRow>(
      'SELECT * FROM login_audit_log WHERE user_id = ? ORDER BY created_at DESC LIMIT ?',
      [userId, limit],
    );
  }

  /**
   * Clear old audit records (keeps last 200).
   */
  async pruneOldRecords(): Promise<void> {
    await this.execute(`
      DELETE FROM login_audit_log
      WHERE id NOT IN (
        SELECT id FROM login_audit_log ORDER BY created_at DESC LIMIT 200
      )
    `);
    log.debug('Old session records pruned');
  }
}

export const sessionRepository = new SessionRepository();
