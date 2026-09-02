/**
 * Migration registry.
 *
 * Rules:
 *   - IDs are unique integers, monotonically increasing (never reuse or renumber)
 *   - All SQL must be idempotent (IF NOT EXISTS)
 *   - Each migration is applied exactly once
 */
export interface Migration {
  id: number;
  name: string;
  up: string;
}

export const MIGRATIONS: Migration[] = [
  // ── Phase M2: Auth session + Device identity tables ──────────────────────────
  {
    id: 1,
    name: 'create_auth_sessions_table',
    up: `
      CREATE TABLE IF NOT EXISTS auth_sessions (
        id           TEXT PRIMARY KEY,
        user_id      TEXT NOT NULL,
        email        TEXT NOT NULL,
        login_mode   TEXT NOT NULL CHECK(login_mode IN ('teacher', 'shared_marker')),
        logged_in_at INTEGER NOT NULL,
        logged_out_at INTEGER,
        device_id    TEXT,
        marker_name  TEXT,
        tenant_id    TEXT
      );
    `,
  },
  {
    id: 2,
    name: 'create_device_identity_table',
    up: `
      CREATE TABLE IF NOT EXISTS device_identity (
        id               TEXT PRIMARY KEY DEFAULT 'singleton',
        uuid             TEXT NOT NULL UNIQUE,
        fingerprint      TEXT NOT NULL,
        model            TEXT,
        manufacturer     TEXT,
        os               TEXT NOT NULL,
        os_version       TEXT,
        app_version      TEXT,
        build_number     TEXT,
        screen_width     INTEGER,
        screen_height    INTEGER,
        timezone         TEXT,
        locale           TEXT,
        installed_at     INTEGER NOT NULL,
        first_login_at   INTEGER,
        last_login_at    INTEGER,
        last_sync_at     INTEGER
      );
    `,
  },
  {
    id: 3,
    name: 'create_login_audit_log_table',
    up: `
      CREATE TABLE IF NOT EXISTS login_audit_log (
        id         TEXT PRIMARY KEY,
        event      TEXT NOT NULL,
        user_id    TEXT,
        email      TEXT,
        details    TEXT,
        created_at INTEGER NOT NULL
      );
    `,
  },
  // ── Phase M4: Examiner Workspace Tables ──────────────────────────────────────
  {
    id: 4,
    name: 'create_m4_workspace_tables',
    up: `
      CREATE TABLE IF NOT EXISTS packages (
        id                 TEXT PRIMARY KEY,
        title              TEXT NOT NULL,
        subject            TEXT NOT NULL,
        class_name         TEXT NOT NULL,
        session            TEXT NOT NULL,
        term               TEXT NOT NULL,
        teacher_name       TEXT NOT NULL,
        question_count     INTEGER NOT NULL DEFAULT 50,
        option_mode        TEXT NOT NULL DEFAULT 'A-D',
        download_date      INTEGER NOT NULL,
        size_bytes         INTEGER NOT NULL DEFAULT 0,
        completion_percent REAL NOT NULL DEFAULT 0,
        is_favorite        INTEGER NOT NULL DEFAULT 0,
        is_recent          INTEGER NOT NULL DEFAULT 0,
        last_opened_at     INTEGER,
        status             TEXT NOT NULL CHECK(status IN ('ready', 'in_progress', 'completed', 'synced'))
      );

      CREATE TABLE IF NOT EXISTS students (
        id                   TEXT PRIMARY KEY,
        package_id           TEXT NOT NULL,
        name                 TEXT NOT NULL,
        roll_number          TEXT NOT NULL,
        omr_id               TEXT NOT NULL,
        admission_number     TEXT NOT NULL,
        status               TEXT NOT NULL CHECK(status IN ('not_started', 'in_progress', 'completed', 'queued', 'synced')),
        score                INTEGER,
        total_score          INTEGER,
        photo_url            TEXT,
        completion_timestamp INTEGER,
        FOREIGN KEY(package_id) REFERENCES packages(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS examiner_notes (
        id         TEXT PRIMARY KEY,
        student_id TEXT NOT NULL,
        package_id TEXT NOT NULL,
        note_type  TEXT NOT NULL CHECK(note_type IN ('absent', 'damaged', 'replacement', 'late', 'requires_review', 'general')),
        content    TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS recent_activities (
        id            TEXT PRIMARY KEY,
        event_type    TEXT NOT NULL,
        title         TEXT NOT NULL,
        description   TEXT NOT NULL,
        metadata_json TEXT,
        created_at    INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS productivity_metrics (
        id                 TEXT PRIMARY KEY DEFAULT 'singleton',
        packages_opened    INTEGER NOT NULL DEFAULT 0,
        students_reviewed  INTEGER NOT NULL DEFAULT 0,
        total_time_seconds INTEGER NOT NULL DEFAULT 0,
        last_active_date   TEXT,
        streak_days        INTEGER NOT NULL DEFAULT 1,
        weekly_data_json   TEXT
      );
    `,
  },
  // ── Phase M5: Secure Package Distribution & Offline Repository Tables ─────
  {
    id: 5,
    name: 'create_m5_repository_tables',
    up: `
      CREATE TABLE IF NOT EXISTS package_versions (
        id             TEXT PRIMARY KEY,
        package_id     TEXT NOT NULL,
        version_number INTEGER NOT NULL DEFAULT 1,
        semver         TEXT NOT NULL DEFAULT '1.0.0',
        download_date  INTEGER NOT NULL,
        manifest_json  TEXT NOT NULL,
        is_active      INTEGER NOT NULL DEFAULT 1,
        size_bytes     INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY(package_id) REFERENCES packages(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS download_queue (
        id               TEXT PRIMARY KEY,
        package_id       TEXT NOT NULL,
        package_title    TEXT NOT NULL,
        url              TEXT NOT NULL,
        status           TEXT NOT NULL CHECK(status IN ('waiting', 'preparing', 'downloading', 'paused', 'verifying', 'extracting', 'importing', 'completed', 'failed', 'cancelled', 'corrupted')),
        bytes_downloaded INTEGER NOT NULL DEFAULT 0,
        total_bytes      INTEGER NOT NULL DEFAULT 0,
        speed_bps        INTEGER NOT NULL DEFAULT 0,
        eta_seconds      INTEGER NOT NULL DEFAULT 0,
        priority         INTEGER NOT NULL DEFAULT 1,
        created_at       INTEGER NOT NULL,
        updated_at       INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS verification_logs (
        id              TEXT PRIMARY KEY,
        package_id      TEXT NOT NULL,
        version_id      TEXT,
        result          TEXT NOT NULL CHECK(result IN ('passed', 'failed')),
        sha256_match    INTEGER NOT NULL DEFAULT 0,
        signature_valid INTEGER NOT NULL DEFAULT 0,
        manifest_valid  INTEGER NOT NULL DEFAULT 0,
        error_message   TEXT,
        created_at      INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS storage_logs (
        id             TEXT PRIMARY KEY,
        package_bytes  INTEGER NOT NULL DEFAULT 0,
        results_bytes  INTEGER NOT NULL DEFAULT 0,
        images_bytes   INTEGER NOT NULL DEFAULT 0,
        cache_bytes    INTEGER NOT NULL DEFAULT 0,
        free_bytes     INTEGER NOT NULL DEFAULT 0,
        recorded_at    INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS package_health (
        package_id    TEXT PRIMARY KEY,
        health_status TEXT NOT NULL CHECK(health_status IN ('healthy', 'warning', 'needs_attention', 'critical')),
        health_score  INTEGER NOT NULL DEFAULT 100,
        issues_json   TEXT,
        checked_at    INTEGER NOT NULL,
        FOREIGN KEY(package_id) REFERENCES packages(id) ON DELETE CASCADE
      );
    `,
  },
  // ── Phase M6: Student Queue & Marking Session Engine ────────────────────────
  {
    id: 6,
    name: 'create_m6_session_tables',
    up: `
      CREATE TABLE IF NOT EXISTS marking_sessions (
        id               TEXT PRIMARY KEY,
        package_id       TEXT NOT NULL,
        student_id       TEXT NOT NULL,
        exam_id          TEXT NOT NULL,
        examiner_id      TEXT NOT NULL,
        marker_name      TEXT NOT NULL,
        started_at       INTEGER NOT NULL,
        last_active_at   INTEGER NOT NULL,
        completed_at     INTEGER,
        state            TEXT NOT NULL CHECK(state IN ('waiting','ready','opened','in_progress','paused','review_pending','completed','locked','cancelled')),
        duration_seconds INTEGER NOT NULL DEFAULT 0,
        revision_count   INTEGER NOT NULL DEFAULT 0,
        current_question INTEGER NOT NULL DEFAULT 1,
        notes            TEXT,
        is_locked        INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY(package_id)  REFERENCES packages(id) ON DELETE CASCADE,
        FOREIGN KEY(student_id)  REFERENCES students(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS session_events (
        id           TEXT PRIMARY KEY,
        session_id   TEXT NOT NULL,
        event_type   TEXT NOT NULL,
        from_state   TEXT,
        to_state     TEXT,
        payload_json TEXT,
        created_at   INTEGER NOT NULL,
        FOREIGN KEY(session_id) REFERENCES marking_sessions(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS student_flags (
        id          TEXT PRIMARY KEY,
        student_id  TEXT NOT NULL,
        package_id  TEXT NOT NULL,
        flag        TEXT NOT NULL CHECK(flag IN ('absent','replacement','damaged','incomplete','requires_review','late_submission','special_case')),
        notes       TEXT,
        created_at  INTEGER NOT NULL,
        FOREIGN KEY(student_id) REFERENCES students(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS student_history (
        id           TEXT PRIMARY KEY,
        student_id   TEXT NOT NULL,
        package_id   TEXT NOT NULL,
        session_id   TEXT,
        event_type   TEXT NOT NULL,
        description  TEXT NOT NULL,
        metadata_json TEXT,
        created_at   INTEGER NOT NULL,
        FOREIGN KEY(student_id) REFERENCES students(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS queue_statistics (
        package_id          TEXT PRIMARY KEY,
        total_students      INTEGER NOT NULL DEFAULT 0,
        completed           INTEGER NOT NULL DEFAULT 0,
        in_progress         INTEGER NOT NULL DEFAULT 0,
        paused              INTEGER NOT NULL DEFAULT 0,
        absent              INTEGER NOT NULL DEFAULT 0,
        replacement         INTEGER NOT NULL DEFAULT 0,
        requires_review     INTEGER NOT NULL DEFAULT 0,
        not_started         INTEGER NOT NULL DEFAULT 0,
        average_time_seconds INTEGER NOT NULL DEFAULT 0,
        completion_percent  REAL NOT NULL DEFAULT 0,
        updated_at          INTEGER NOT NULL,
        FOREIGN KEY(package_id) REFERENCES packages(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS resume_state (
        id               TEXT PRIMARY KEY DEFAULT 'singleton',
        last_package_id  TEXT,
        last_student_id  TEXT,
        last_session_id  TEXT,
        last_screen_path TEXT,
        last_question    INTEGER NOT NULL DEFAULT 1,
        updated_at       INTEGER NOT NULL
      );
    `,
  },
  // ── Phase M7: Scanner & Camera Capture Engine ─────────────────────────────
  {
    id: 7,
    name: 'create_m7_scanner_tables',
    up: `
      CREATE TABLE IF NOT EXISTS scan_sessions (
        id               TEXT PRIMARY KEY,
        student_id       TEXT NOT NULL,
        package_id       TEXT NOT NULL,
        marking_session_id TEXT,
        state            TEXT NOT NULL CHECK(state IN ('idle','initializing','ready','detecting','aligned','capturing','processing','completed','failed')),
        started_at       INTEGER NOT NULL,
        completed_at     INTEGER,
        attempt_count    INTEGER NOT NULL DEFAULT 0,
        best_attempt_id  TEXT,
        qr_payload_json  TEXT,
        FOREIGN KEY(student_id)  REFERENCES students(id) ON DELETE CASCADE,
        FOREIGN KEY(package_id)  REFERENCES packages(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS scan_attempts (
        id               TEXT PRIMARY KEY,
        scan_session_id  TEXT NOT NULL,
        attempt_number   INTEGER NOT NULL,
        timestamp        INTEGER NOT NULL,
        capture_time_ms  INTEGER NOT NULL DEFAULT 0,
        blur_score       REAL NOT NULL DEFAULT 0,
        brightness       REAL NOT NULL DEFAULT 0,
        rotation         REAL NOT NULL DEFAULT 0,
        perspective_score REAL NOT NULL DEFAULT 0,
        processing_time_ms INTEGER NOT NULL DEFAULT 0,
        capture_method   TEXT NOT NULL CHECK(capture_method IN ('auto','manual')),
        outcome          TEXT NOT NULL CHECK(outcome IN ('success','failed','retake')),
        image_path       TEXT,
        enhanced_image_path TEXT,
        FOREIGN KEY(scan_session_id) REFERENCES scan_sessions(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS scan_checkpoints (
        id               TEXT PRIMARY KEY,
        scan_session_id  TEXT NOT NULL,
        name             TEXT NOT NULL CHECK(name IN ('camera_ready','sheet_detected','aligned','captured','enhanced','forwarded')),
        reached_at       INTEGER NOT NULL,
        metadata_json    TEXT,
        FOREIGN KEY(scan_session_id) REFERENCES scan_sessions(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS scanner_settings (
        id                   TEXT PRIMARY KEY DEFAULT 'singleton',
        flash_mode           TEXT NOT NULL DEFAULT 'off' CHECK(flash_mode IN ('auto','on','off','torch')),
        auto_capture_enabled INTEGER NOT NULL DEFAULT 1,
        grid_enabled         INTEGER NOT NULL DEFAULT 0,
        auto_enhance_enabled INTEGER NOT NULL DEFAULT 1,
        capture_quality      REAL NOT NULL DEFAULT 0.9,
        stability_duration_ms INTEGER NOT NULL DEFAULT 1500,
        blur_threshold       REAL NOT NULL DEFAULT 0.6,
        brightness_min       REAL NOT NULL DEFAULT 0.3,
        brightness_max       REAL NOT NULL DEFAULT 0.85
      );
    `,
  },
  // ── Phase M8: Computer Vision & Review Engine ─────────────────────────────
  {
    id: 8,
    name: 'create_m8_vision_tables',
    up: `
      CREATE TABLE IF NOT EXISTS vision_results (
        id                    TEXT PRIMARY KEY,
        scan_session_id       TEXT NOT NULL,
        student_id            TEXT NOT NULL,
        package_id            TEXT NOT NULL,
        provider              TEXT NOT NULL CHECK(provider IN ('mock','opencv','ai')),
        analysis_started_at   INTEGER NOT NULL,
        analysis_completed_at INTEGER NOT NULL,
        processing_time_ms    INTEGER NOT NULL DEFAULT 0,
        overall_confidence    REAL NOT NULL DEFAULT 0,
        warning_count         INTEGER NOT NULL DEFAULT 0,
        warnings_json         TEXT,
        is_reviewed           INTEGER NOT NULL DEFAULT 0,
        question_count        INTEGER NOT NULL DEFAULT 0,
        image_path            TEXT NOT NULL,
        enhanced_image_path   TEXT,
        FOREIGN KEY(scan_session_id) REFERENCES scan_sessions(id) ON DELETE CASCADE,
        FOREIGN KEY(student_id)      REFERENCES students(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS answer_records (
        id                TEXT PRIMARY KEY,
        result_id         TEXT NOT NULL,
        question_number   INTEGER NOT NULL,
        detected_answer   TEXT,
        state             TEXT NOT NULL CHECK(state IN ('filled','empty','double_filled','smudged','unreadable','partial')),
        confidence        REAL NOT NULL DEFAULT 0,
        review_state      TEXT NOT NULL DEFAULT 'pending' CHECK(review_state IN ('accepted','corrected','voided','pending')),
        corrected_answer  TEXT,
        corrected_by      TEXT,
        corrected_at      INTEGER,
        correction_reason TEXT,
        bbox_json         TEXT,
        FOREIGN KEY(result_id) REFERENCES vision_results(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS corrections (
        id               TEXT PRIMARY KEY,
        result_id        TEXT NOT NULL,
        question_number  INTEGER NOT NULL,
        original_answer  TEXT,
        corrected_answer TEXT,
        examiner_id      TEXT NOT NULL,
        timestamp        INTEGER NOT NULL,
        reason           TEXT,
        FOREIGN KEY(result_id) REFERENCES vision_results(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS score_records (
        id               TEXT PRIMARY KEY,
        result_id        TEXT NOT NULL UNIQUE,
        student_id       TEXT NOT NULL,
        package_id       TEXT NOT NULL,
        total_questions  INTEGER NOT NULL,
        answered         INTEGER NOT NULL DEFAULT 0,
        correct          INTEGER NOT NULL DEFAULT 0,
        wrong            INTEGER NOT NULL DEFAULT 0,
        voided           INTEGER NOT NULL DEFAULT 0,
        score            REAL NOT NULL DEFAULT 0,
        max_score        REAL NOT NULL DEFAULT 0,
        percentage       REAL NOT NULL DEFAULT 0,
        calculated_at    INTEGER NOT NULL,
        FOREIGN KEY(result_id) REFERENCES vision_results(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS vision_attempts (
        id                 TEXT PRIMARY KEY,
        scan_session_id    TEXT NOT NULL,
        result_id          TEXT NOT NULL,
        attempt_number     INTEGER NOT NULL,
        provider           TEXT NOT NULL,
        overall_confidence REAL NOT NULL DEFAULT 0,
        created_at         INTEGER NOT NULL,
        is_selected        INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY(scan_session_id) REFERENCES scan_sessions(id) ON DELETE CASCADE
      );
    `,
  },
  // ── Phase M9: Result Finalization, Vault & Sync Engine ─────────────────────
  {
    id: 9,
    name: 'create_m9_result_vault_tables',
    up: `
      CREATE TABLE IF NOT EXISTS finalized_results (
        id                     TEXT PRIMARY KEY,
        result_id              TEXT NOT NULL,
        package_id             TEXT NOT NULL,
        package_version        INTEGER NOT NULL DEFAULT 1,
        exam_id                TEXT NOT NULL,
        student_id             TEXT NOT NULL,
        student_omr_id         TEXT NOT NULL,
        student_name           TEXT NOT NULL,
        admission_number       TEXT NOT NULL,
        school_tenant_id       TEXT,
        subject                TEXT NOT NULL,
        class_name             TEXT NOT NULL,
        examiner_id            TEXT NOT NULL,
        marker_name            TEXT NOT NULL,
        device_id              TEXT NOT NULL,
        marking_session_id     TEXT,
        scan_attempt_id        TEXT,
        vision_provider        TEXT NOT NULL DEFAULT 'mock',
        recognition_timestamp  INTEGER NOT NULL,
        review_timestamp       INTEGER NOT NULL,
        finalized_at           INTEGER NOT NULL,
        question_count         INTEGER NOT NULL DEFAULT 50,
        option_mode            TEXT NOT NULL DEFAULT 'A-D',
        score                  REAL NOT NULL DEFAULT 0,
        percentage             REAL NOT NULL DEFAULT 0,
        correct_count          INTEGER NOT NULL DEFAULT 0,
        wrong_count            INTEGER NOT NULL DEFAULT 0,
        unanswered_count       INTEGER NOT NULL DEFAULT 0,
        void_count             INTEGER NOT NULL DEFAULT 0,
        revision               INTEGER NOT NULL DEFAULT 1,
        integrity_hash         TEXT NOT NULL,
        sync_state             TEXT NOT NULL CHECK(sync_state IN ('draft','finalized','queued','syncing','synced','retrying','conflict','failed','archived')),
        payload_json           TEXT NOT NULL,
        FOREIGN KEY(package_id) REFERENCES packages(id) ON DELETE CASCADE,
        FOREIGN KEY(student_id) REFERENCES students(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS result_revisions (
        id                   TEXT PRIMARY KEY,
        finalized_result_id  TEXT NOT NULL,
        revision             INTEGER NOT NULL,
        previous_hash        TEXT,
        new_hash             TEXT NOT NULL,
        changed_by           TEXT NOT NULL,
        reason               TEXT NOT NULL,
        changes_json         TEXT NOT NULL,
        created_at           INTEGER NOT NULL,
        FOREIGN KEY(finalized_result_id) REFERENCES finalized_results(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS result_sync_queue (
        id                          TEXT PRIMARY KEY,
        finalized_result_id         TEXT NOT NULL UNIQUE,
        idempotency_key             TEXT NOT NULL UNIQUE,
        revision                    INTEGER NOT NULL DEFAULT 1,
        priority                    INTEGER NOT NULL DEFAULT 1,
        status                      TEXT NOT NULL CHECK(status IN ('queued','syncing','synced','retrying','conflict','failed')),
        attempt_count               INTEGER NOT NULL DEFAULT 0,
        last_attempt_at             INTEGER,
        next_retry_at               INTEGER,
        last_error                  TEXT,
        server_acknowledgement_json TEXT,
        created_at                  INTEGER NOT NULL,
        updated_at                  INTEGER NOT NULL,
        FOREIGN KEY(finalized_result_id) REFERENCES finalized_results(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS result_conflicts (
        id                   TEXT PRIMARY KEY,
        finalized_result_id  TEXT NOT NULL,
        local_revision       INTEGER NOT NULL,
        server_revision      INTEGER,
        local_hash           TEXT NOT NULL,
        server_hash          TEXT,
        conflict_type        TEXT NOT NULL CHECK(conflict_type IN ('duplicate_result','revision_mismatch','hash_mismatch','package_mismatch','student_mismatch')),
        details_json         TEXT,
        resolution_state     TEXT NOT NULL CHECK(resolution_state IN ('unresolved','resolved_keep_local','resolved_accept_server','resolved_admin_required')),
        created_at           INTEGER NOT NULL,
        resolved_at          INTEGER,
        FOREIGN KEY(finalized_result_id) REFERENCES finalized_results(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_finalized_results_package ON finalized_results(package_id);
      CREATE INDEX IF NOT EXISTS idx_finalized_results_student ON finalized_results(student_id);
      CREATE INDEX IF NOT EXISTS idx_finalized_results_sync ON finalized_results(sync_state);
      CREATE INDEX IF NOT EXISTS idx_sync_queue_status ON result_sync_queue(status);
    `,
  },
];

