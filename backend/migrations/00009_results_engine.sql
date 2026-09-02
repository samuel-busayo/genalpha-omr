-- Migration: 00009_results_engine
-- Created: 2026-07-07
-- Extends the existing results feature with the full ingestion pipeline.

-- Result Packages — received from the Marker Mobile App
CREATE TABLE result_packages (
    id                 UUID        PRIMARY KEY,
    tenant_id          UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    exam_id            UUID        NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
    exam_package_id    UUID        REFERENCES exam_packages(id) ON DELETE SET NULL,

    marker_name        TEXT        NOT NULL,
    device_id          TEXT        NOT NULL,
    package_version    INT         NOT NULL DEFAULT 1,

    status             TEXT        NOT NULL DEFAULT 'uploaded'
                                   CHECK (status IN (
                                     'uploaded', 'verified', 'validated',
                                     'awaiting_approval', 'approved', 'published', 'archived', 'rejected'
                                   )),

    package_hash       TEXT        NOT NULL,
    digital_signature  TEXT        NOT NULL,
    metadata           JSONB       NOT NULL DEFAULT '{}'::jsonb,

    rejected_reason    TEXT,
    approved_by        UUID        REFERENCES users(id),
    approved_at        TIMESTAMPTZ,
    published_at       TIMESTAMPTZ,

    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_result_packages_tenant ON result_packages (tenant_id);
CREATE INDEX idx_result_packages_exam ON result_packages (exam_id);
CREATE INDEX idx_result_packages_status ON result_packages (status);

CREATE TRIGGER set_updated_at_result_packages
    BEFORE UPDATE ON result_packages
    FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

-- Individual result items — one row per question per student per revision
CREATE TABLE result_items (
    id                 UUID        PRIMARY KEY,
    result_package_id  UUID        NOT NULL REFERENCES result_packages(id) ON DELETE CASCADE,
    tenant_id          UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    student_id         UUID        NOT NULL,
    question_number    INT         NOT NULL,

    original_value     TEXT,       -- As detected by Vision Engine
    corrected_value    TEXT,       -- After marker review
    confidence         NUMERIC(5,4),
    bubble_state       TEXT        CHECK (bubble_state IN ('filled','empty','double','smudged','unreadable')),
    revision           INT         NOT NULL DEFAULT 1,

    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_result_items_package ON result_items (result_package_id);
CREATE INDEX idx_result_items_student ON result_items (student_id);

-- Conflict Registry — conflicts are NEVER silently resolved
CREATE TABLE result_conflicts (
    id                 UUID        PRIMARY KEY,
    tenant_id          UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    result_package_id  UUID        NOT NULL REFERENCES result_packages(id) ON DELETE CASCADE,
    conflict_type      TEXT        NOT NULL
                                   CHECK (conflict_type IN (
                                     'duplicate_student', 'duplicate_result',
                                     'package_version_mismatch', 'revision_conflict',
                                     'multiple_markers', 'checksum_mismatch'
                                   )),
    details            JSONB       NOT NULL DEFAULT '{}'::jsonb,
    resolved_by        UUID        REFERENCES users(id),
    resolved_at        TIMESTAMPTZ,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_result_conflicts_tenant ON result_conflicts (tenant_id);
CREATE INDEX idx_result_conflicts_package ON result_conflicts (result_package_id);
