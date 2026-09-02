-- Migration: 00007_omr_generation_engine
-- Created: 2026-07-07

CREATE TABLE omr_templates (
    id                 UUID        PRIMARY KEY,
    tenant_id          UUID        REFERENCES tenants(id) ON DELETE CASCADE, -- NULL means global GenAlpha template
    name               TEXT        NOT NULL,
    version            INT         NOT NULL DEFAULT 1,
    paper_profile      TEXT        NOT NULL CHECK (paper_profile IN ('A4 Portrait', 'Letter Portrait')),
    layout_manifest    JSONB       NOT NULL,
    
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_omr_templates_tenant ON omr_templates (tenant_id);

CREATE TRIGGER set_updated_at_omr_templates
    BEFORE UPDATE ON omr_templates
    FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

CREATE TABLE omr_render_jobs (
    id                 UUID        PRIMARY KEY,
    tenant_id          UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    exam_id            UUID        NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
    template_id        UUID        NOT NULL REFERENCES omr_templates(id) ON DELETE RESTRICT,
    
    status             TEXT        NOT NULL DEFAULT 'pending' 
                                   CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
    pdf_url            TEXT,
    manifest_url       TEXT,
    error_message      TEXT,
    
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_omr_render_jobs_tenant ON omr_render_jobs (tenant_id);
CREATE INDEX idx_omr_render_jobs_exam ON omr_render_jobs (exam_id);

CREATE TRIGGER set_updated_at_omr_render_jobs
    BEFORE UPDATE ON omr_render_jobs
    FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();
