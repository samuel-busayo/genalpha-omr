-- Migration: 00005_student_registry
-- Created: 2026-07-07

-- 1. Tenant Sequences (For auto-generating school-scoped OMR IDs)
CREATE TABLE tenant_sequences (
    tenant_id       UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    sequence_name   TEXT        NOT NULL,
    current_value   BIGINT      NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (tenant_id, sequence_name)
);

CREATE TRIGGER set_updated_at_tenant_sequences
    BEFORE UPDATE ON tenant_sequences
    FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

-- 2. Students
DROP TABLE IF EXISTS students CASCADE;

CREATE TABLE students (
    id               UUID        PRIMARY KEY,
    tenant_id        UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    omr_id           TEXT        NOT NULL, -- e.g. "GREEN-000001"
    full_name        TEXT        NOT NULL,
    admission_number TEXT,
    gender           TEXT,
    class_id         UUID        NOT NULL REFERENCES classes(id) ON DELETE RESTRICT,
    arm              TEXT,                 -- Optional stream (e.g., "Gold")
    status           TEXT        NOT NULL DEFAULT 'active'
                                 CHECK (status IN ('active', 'archived', 'soft_deleted')),
    notes            TEXT,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, omr_id)
);

CREATE INDEX idx_students_tenant ON students (tenant_id);
CREATE INDEX idx_students_omr_id ON students (tenant_id, omr_id);
CREATE INDEX idx_students_class ON students (class_id);
CREATE INDEX idx_students_name ON students USING gin (to_tsvector('english', full_name));

CREATE TRIGGER set_updated_at_students
    BEFORE UPDATE ON students
    FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();
