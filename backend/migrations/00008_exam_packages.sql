-- Migration: 00008_exam_packages
-- Created: 2026-07-07

DROP TABLE IF EXISTS exam_packages CASCADE;

CREATE TABLE exam_packages (
    id                 UUID        PRIMARY KEY,
    tenant_id          UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    exam_id            UUID        NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
    
    version            INT         NOT NULL DEFAULT 1,
    status             TEXT        NOT NULL DEFAULT 'draft' 
                                   CHECK (status IN ('draft', 'generated', 'downloaded', 'opened', 'marking', 'uploaded', 'approved', 'archived', 'revoked')),
                                   
    file_url           TEXT,
    package_hash       TEXT,
    digital_signature  TEXT,
    metadata           JSONB       NOT NULL DEFAULT '{}'::jsonb,
    
    created_by         UUID        NOT NULL REFERENCES users(id),
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_exam_packages_tenant ON exam_packages (tenant_id);
CREATE INDEX idx_exam_packages_exam ON exam_packages (exam_id);
CREATE INDEX idx_exam_packages_status ON exam_packages (status);

CREATE TRIGGER set_updated_at_exam_packages
    BEFORE UPDATE ON exam_packages
    FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();
