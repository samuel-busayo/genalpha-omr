-- Migration: 00004_academic_management
-- Created: 2026-07-07

-- 1. Alter tenants to support academic_structure
ALTER TABLE tenants
ADD COLUMN academic_structure TEXT NOT NULL DEFAULT 'Three Terms'
CHECK (academic_structure IN ('Annual', 'Three Terms', 'Two Semesters'));

-- 2. Academic Sessions
CREATE TABLE academic_sessions (
    id              UUID        PRIMARY KEY,
    tenant_id       UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name            TEXT        NOT NULL, -- e.g. "2026/2027"
    is_active       BOOLEAN     NOT NULL DEFAULT FALSE,
    status          TEXT        NOT NULL DEFAULT 'draft'
                                CHECK (status IN ('draft', 'active', 'archived')),
    start_date      DATE,
    end_date        DATE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, name)
);

CREATE INDEX idx_academic_sessions_tenant ON academic_sessions (tenant_id);
CREATE INDEX idx_sessions_active ON academic_sessions (tenant_id) WHERE is_active = TRUE;

CREATE TRIGGER set_updated_at_academic_sessions
    BEFORE UPDATE ON academic_sessions
    FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

-- 3. Classes
CREATE TABLE classes (
    id              UUID        PRIMARY KEY,
    tenant_id       UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name            TEXT        NOT NULL, -- e.g. "JSS1"
    arms            TEXT[],               -- e.g. '{"Gold", "Silver"}' (optional streams)
    status          TEXT        NOT NULL DEFAULT 'active'
                                CHECK (status IN ('active', 'archived')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, name)
);

CREATE INDEX idx_classes_tenant ON classes (tenant_id);

CREATE TRIGGER set_updated_at_classes
    BEFORE UPDATE ON classes
    FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

-- 4. Subjects
CREATE TABLE subjects (
    id              UUID        PRIMARY KEY,
    tenant_id       UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name            TEXT        NOT NULL, -- e.g. "Mathematics"
    code            TEXT,                 -- e.g. "MTH101"
    status          TEXT        NOT NULL DEFAULT 'active'
                                CHECK (status IN ('active', 'archived')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, name)
);

CREATE INDEX idx_subjects_tenant ON subjects (tenant_id);

CREATE TRIGGER set_updated_at_subjects
    BEFORE UPDATE ON subjects
    FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

-- 5. Subject Assignments (Mapping Subjects to Classes)
CREATE TABLE subject_assignments (
    class_id        UUID        NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    subject_id      UUID        NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (class_id, subject_id)
);
