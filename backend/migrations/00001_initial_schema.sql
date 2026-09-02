-- GenAlpha OMR — Initial Database Schema
-- Migration: 00001_initial_schema
-- Created: 2025-01-01
--
-- This migration creates the complete base schema for the multi-tenant
-- GenAlpha OMR platform. Every table includes a tenant_id column for
-- row-level tenant isolation.
--
-- UUIDs are generated using UUIDv7 (time-ordered) at the application layer.
-- Timestamps are stored as TIMESTAMPTZ (UTC always).

-- ── Extensions ────────────────────────────────────────────────────────────────

CREATE EXTENSION IF NOT EXISTS "pgcrypto";   -- For gen_random_uuid fallback
CREATE EXTENSION IF NOT EXISTS "pg_trgm";    -- For efficient text search

-- ── TENANTS (Schools) ─────────────────────────────────────────────────────────
-- Each row represents one school's isolated workspace.

CREATE TABLE tenants (
    id              UUID        PRIMARY KEY,
    name            TEXT        NOT NULL,
    slug            TEXT        NOT NULL UNIQUE,  -- Used in subdomain: {slug}-omr.*
    logo_url        TEXT,
    theme_primary   TEXT        NOT NULL DEFAULT '#002147',
    theme_secondary TEXT        NOT NULL DEFAULT '#FFD700',
    contact_email   TEXT        NOT NULL,
    contact_phone   TEXT,
    address         TEXT,
    is_active       BOOLEAN     NOT NULL DEFAULT TRUE,
    plan            TEXT        NOT NULL DEFAULT 'free'
                                CHECK (plan IN ('free', 'starter', 'pro', 'enterprise')),
    plan_expires_at TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_tenants_slug     ON tenants (slug);
CREATE INDEX idx_tenants_active   ON tenants (is_active);

-- ── USERS ──────────────────────────────────────────────────────────────────────
-- Platform users. Super admins have tenant_id = NULL.

CREATE TABLE users (
    id              UUID        PRIMARY KEY,
    tenant_id       UUID        REFERENCES tenants(id) ON DELETE CASCADE,
    email           TEXT        NOT NULL,
    password_hash   TEXT        NOT NULL,    -- Argon2id
    full_name       TEXT        NOT NULL,
    role            TEXT        NOT NULL
                                CHECK (role IN ('super_admin', 'admin', 'examiner', 'viewer')),
    is_active       BOOLEAN     NOT NULL DEFAULT TRUE,
    email_verified  BOOLEAN     NOT NULL DEFAULT FALSE,
    last_login_at   TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, email)
);

CREATE INDEX idx_users_tenant     ON users (tenant_id);
CREATE INDEX idx_users_email      ON users (email);
CREATE INDEX idx_users_role       ON users (tenant_id, role);

-- ── REFRESH TOKENS ────────────────────────────────────────────────────────────
-- Stored as hashed values — raw tokens are never persisted.

CREATE TABLE refresh_tokens (
    id              UUID        PRIMARY KEY,
    user_id         UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash      TEXT        NOT NULL UNIQUE,  -- SHA-256 of the raw token
    device_name     TEXT,                          -- Optional: "Chrome on macOS"
    ip_address      TEXT,
    expires_at      TIMESTAMPTZ NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    revoked_at      TIMESTAMPTZ          -- NULL = still valid
);

CREATE INDEX idx_refresh_tokens_user      ON refresh_tokens (user_id);
CREATE INDEX idx_refresh_tokens_hash      ON refresh_tokens (token_hash);
CREATE INDEX idx_refresh_tokens_expires   ON refresh_tokens (expires_at);

-- ── AUDIT LOGS ────────────────────────────────────────────────────────────────
-- Append-only audit trail. Never update or delete rows.

CREATE TABLE audit_logs (
    id              UUID        PRIMARY KEY,
    tenant_id       UUID        REFERENCES tenants(id) ON DELETE SET NULL,
    user_id         UUID        REFERENCES users(id)   ON DELETE SET NULL,
    action          TEXT        NOT NULL,       -- e.g. "POST /api/v1/exams"
    resource_type   TEXT,                       -- e.g. "exam", "student"
    resource_id     UUID,
    metadata        JSONB,                      -- Extra structured context
    ip_address      TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_tenant     ON audit_logs (tenant_id, created_at DESC);
CREATE INDEX idx_audit_user       ON audit_logs (user_id, created_at DESC);

-- ── EXAMS ─────────────────────────────────────────────────────────────────────

CREATE TABLE exams (
    id              UUID        PRIMARY KEY,
    tenant_id       UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    title           TEXT        NOT NULL,
    subject         TEXT        NOT NULL,
    class_level     TEXT        NOT NULL,   -- e.g. "JSS1", "SS2"
    arm             TEXT,                   -- e.g. "All", "Science", "Arts"
    academic_year   TEXT        NOT NULL,   -- e.g. "2024/2025"
    term            TEXT        NOT NULL    -- e.g. "First Term"
                                CHECK (term IN ('First Term', 'Second Term', 'Third Term')),
    duration_mins   INTEGER     NOT NULL    CHECK (duration_mins > 0),
    total_questions INTEGER     NOT NULL
                                CHECK (total_questions IN (20, 40, 60, 80, 100)),
    omr_variant     INTEGER     NOT NULL
                                CHECK (omr_variant IN (20, 40, 60, 80, 100)),
    instructions    TEXT,
    status          TEXT        NOT NULL DEFAULT 'draft'
                                CHECK (status IN ('draft', 'published', 'archived')),
    created_by      UUID        REFERENCES users(id) ON DELETE SET NULL,
    published_at    TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_exams_tenant       ON exams (tenant_id);
CREATE INDEX idx_exams_status       ON exams (tenant_id, status);
CREATE INDEX idx_exams_class        ON exams (tenant_id, class_level, academic_year);

-- ── ANSWER KEYS ───────────────────────────────────────────────────────────────
-- One row per question per exam.

CREATE TABLE answer_keys (
    id              UUID        PRIMARY KEY,
    exam_id         UUID        NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
    tenant_id       UUID        NOT NULL,
    question_no     INTEGER     NOT NULL    CHECK (question_no > 0),
    correct_option  TEXT        NOT NULL    CHECK (correct_option IN ('A', 'B', 'C', 'D', 'E')),
    marks           NUMERIC     NOT NULL DEFAULT 1   CHECK (marks >= 0),
    UNIQUE (exam_id, question_no)
);

CREATE INDEX idx_answer_keys_exam   ON answer_keys (exam_id);

-- ── STUDENTS ──────────────────────────────────────────────────────────────────

CREATE TABLE students (
    id              UUID        PRIMARY KEY,
    tenant_id       UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    admission_no    TEXT        NOT NULL,
    full_name       TEXT        NOT NULL,
    class_level     TEXT        NOT NULL,
    arm             TEXT,
    gender          TEXT        CHECK (gender IN ('male', 'female', 'other')),
    schmgt_student_id TEXT,                -- Optional: link to SchMgtPortal record
    metadata        JSONB,                 -- Flexible extra fields
    is_active       BOOLEAN     NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, admission_no)
);

CREATE INDEX idx_students_tenant      ON students (tenant_id);
CREATE INDEX idx_students_class       ON students (tenant_id, class_level, arm);
CREATE INDEX idx_students_admission   ON students (tenant_id, admission_no);

-- Full-text search on student name
CREATE INDEX idx_students_name_trgm ON students USING GIN (full_name gin_trgm_ops);

-- ── EXAM–STUDENT ENROLMENTS ───────────────────────────────────────────────────
-- Which students are enrolled in which exam.

CREATE TABLE exam_enrolments (
    id              UUID        PRIMARY KEY,
    exam_id         UUID        NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
    student_id      UUID        NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    tenant_id       UUID        NOT NULL,
    qr_code_data    TEXT        NOT NULL UNIQUE,  -- Encoded in the OMR sheet QR
    seat_number     INTEGER,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (exam_id, student_id)
);

CREATE INDEX idx_enrolments_exam    ON exam_enrolments (exam_id);
CREATE INDEX idx_enrolments_student ON exam_enrolments (student_id);
CREATE INDEX idx_enrolments_qr      ON exam_enrolments (qr_code_data);

-- ── EXAM PACKAGES ─────────────────────────────────────────────────────────────
-- Signed, versioned bundles downloaded by the mobile marking app.

CREATE TABLE exam_packages (
    id              UUID        PRIMARY KEY,
    tenant_id       UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    exam_id         UUID        NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
    version         INTEGER     NOT NULL DEFAULT 1,
    hmac_signature  TEXT        NOT NULL,   -- HMAC-SHA256 hex of package contents
    package_hash    TEXT        NOT NULL,   -- SHA-256 of the raw binary package
    download_url    TEXT        NOT NULL,   -- Supabase Storage signed URL or similar
    download_count  INTEGER     NOT NULL DEFAULT 0,
    is_valid        BOOLEAN     NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at      TIMESTAMPTZ,
    UNIQUE (exam_id, version)
);

CREATE INDEX idx_packages_exam      ON exam_packages (exam_id);
CREATE INDEX idx_packages_tenant    ON exam_packages (tenant_id);

-- ── MARKING SESSIONS ─────────────────────────────────────────────────────────
-- Tracks each offline marking session on a mobile device.

CREATE TABLE marking_sessions (
    id              UUID        PRIMARY KEY,
    tenant_id       UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    exam_id         UUID        NOT NULL REFERENCES exams(id),
    package_id      UUID        NOT NULL REFERENCES exam_packages(id),
    device_id       TEXT        NOT NULL,   -- Unique device identifier
    marked_by       UUID        REFERENCES users(id) ON DELETE SET NULL,
    started_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at    TIMESTAMPTZ,
    synced_at       TIMESTAMPTZ,
    status          TEXT        NOT NULL DEFAULT 'in_progress'
                                CHECK (status IN ('in_progress', 'completed', 'synced', 'approved'))
);

CREATE INDEX idx_sessions_exam      ON marking_sessions (exam_id);
CREATE INDEX idx_sessions_tenant    ON marking_sessions (tenant_id);

-- ── MARKED SHEETS ─────────────────────────────────────────────────────────────
-- One row per student answer sheet processed during a marking session.

CREATE TABLE marked_sheets (
    id              UUID        PRIMARY KEY,
    tenant_id       UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    session_id      UUID        NOT NULL REFERENCES marking_sessions(id),
    enrolment_id    UUID        NOT NULL REFERENCES exam_enrolments(id),
    student_id      UUID        NOT NULL REFERENCES students(id),
    exam_id         UUID        NOT NULL REFERENCES exams(id),
    raw_answers     JSONB       NOT NULL,   -- {"1": "A", "2": "C", ...}
    computed_score  NUMERIC,               -- Calculated server-side after sync
    total_questions INTEGER     NOT NULL,
    status          TEXT        NOT NULL DEFAULT 'pending'
                                CHECK (status IN ('pending', 'approved', 'disputed', 'voided')),
    marked_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    synced_at       TIMESTAMPTZ,
    approved_at     TIMESTAMPTZ,
    approved_by     UUID        REFERENCES users(id) ON DELETE SET NULL,
    UNIQUE (session_id, student_id)
);

CREATE INDEX idx_sheets_session     ON marked_sheets (session_id);
CREATE INDEX idx_sheets_student     ON marked_sheets (student_id);
CREATE INDEX idx_sheets_exam        ON marked_sheets (exam_id, tenant_id);
CREATE INDEX idx_sheets_status      ON marked_sheets (tenant_id, status);

-- ── AUTOMATIC updated_at TRIGGER ─────────────────────────────────────────────

CREATE OR REPLACE FUNCTION trigger_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply to all tables with updated_at columns
CREATE TRIGGER set_updated_at_tenants
    BEFORE UPDATE ON tenants
    FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

CREATE TRIGGER set_updated_at_users
    BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

CREATE TRIGGER set_updated_at_exams
    BEFORE UPDATE ON exams
    FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

CREATE TRIGGER set_updated_at_students
    BEFORE UPDATE ON students
    FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();
