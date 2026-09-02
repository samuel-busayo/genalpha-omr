// ============================================================
// AuthRepository — SQLite persistence for auth session data
// ============================================================

import * as Crypto from 'expo-crypto';
import { BaseRepository } from './BaseRepository';
import { logger } from '@/utils/logger';
import type { UserSession, LoginMode } from '@/types/auth';

const log = logger.create('AuthRepository');

interface AuthSessionRow {
  id: string;
  user_id: string;
  email: string;
  login_mode: LoginMode;
  logged_in_at: number;
  logged_out_at: number | null;
  device_id: string | null;
  marker_name: string | null;
  tenant_id: string | null;
}

interface AuditLogRow {
  id: string;
  event: string;
  user_id: string | null;
  email: string | null;
  details: string | null;
  created_at: number;
}

export class AuthRepository extends BaseRepository {
  /**
   * Save a new session record on login.
   */
  async saveSession(session: UserSession, deviceId: string | null, markerName?: string): Promise<string> {
    const id = await Crypto.randomUUID();
    await this.execute(
      `INSERT INTO auth_sessions (id, user_id, email, login_mode, logged_in_at, device_id, marker_name, tenant_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        session.id,
        session.email,
        session.loginMode,
        session.loginAt,
        deviceId,
        markerName ?? null,
        session.tenantId,
      ],
    );
    log.info('Auth session saved', { sessionId: id });
    return id;
  }

  /**
   * Mark a session as logged out.
   */
  async markLoggedOut(sessionId: string): Promise<void> {
    await this.execute(
      'UPDATE auth_sessions SET logged_out_at = ? WHERE id = ?',
      [Date.now(), sessionId],
    );
    log.info('Auth session closed', { sessionId });
  }

  /**
   * Get the most recent active session (not logged out).
   */
  async getLastSession(): Promise<AuthSessionRow | null> {
    return this.queryFirst<AuthSessionRow>(
      'SELECT * FROM auth_sessions WHERE logged_out_at IS NULL ORDER BY logged_in_at DESC LIMIT 1',
    );
  }

  /**
   * Log an auth event (login success, failure, token refresh, etc.) for audit.
   */
  async logAuditEvent(
    event: string,
    userId: string | null = null,
    email: string | null = null,
    details: Record<string, unknown> | null = null,
  ): Promise<void> {
    const id = await Crypto.randomUUID();
    await this.execute(
      `INSERT INTO login_audit_log (id, event, user_id, email, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [id, event, userId, email, details ? JSON.stringify(details) : null, Date.now()],
    );
  }

  /**
   * Get recent audit log entries.
   */
  async getAuditLog(limit = 50): Promise<AuditLogRow[]> {
    return this.queryAll<AuditLogRow>(
      'SELECT * FROM login_audit_log ORDER BY created_at DESC LIMIT ?',
      [limit],
    );
  }

  /**
   * Delete all session records (on full app reset).
   */
  async clearAll(): Promise<void> {
    await this.execute('DELETE FROM auth_sessions');
    log.info('All auth sessions cleared');
  }
}

export const authRepository = new AuthRepository();
