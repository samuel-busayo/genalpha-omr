-- Migration: 00006_examination_engine
-- Created: 2026-07-07

DROP TABLE IF EXISTS exams CASCADE;

CREATE TABLE exams (
    id                 UUID        PRIMARY KEY,
    tenant_id          UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    session_id         UUID        NOT NULL REFERENCES academic_sessions(id) ON DELETE RESTRICT,
    class_id           UUID        NOT NULL REFERENCES classes(id) ON DELETE RESTRICT,
    subject_id         UUID        NOT NULL REFERENCES subjects(id) ON DELETE RESTRICT,
    
    title              TEXT        NOT NULL,
    question_count     INT         NOT NULL CHECK (question_count >= 5 AND question_count <= 100),
    option_mode        TEXT        NOT NULL CHECK (option_mode IN ('A-D', 'A-E')),
    score_per_question DECIMAL     NOT NULL DEFAULT 1.0,
    
    answer_key         JSONB       NOT NULL DEFAULT '{}'::jsonb,
    qr_configuration   JSONB       NOT NULL DEFAULT '{}'::jsonb,
    instructions       TEXT,
    
    package_version    INT         NOT NULL DEFAULT 1,
    status             TEXT        NOT NULL DEFAULT 'draft' 
                                   CHECK (status IN ('draft', 'ready', 'generated', 'marking', 'completed', 'archived')),
                                   
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_exams_tenant ON exams (tenant_id);
CREATE INDEX idx_exams_session ON exams (session_id);
CREATE INDEX idx_exams_class ON exams (class_id);
CREATE INDEX idx_exams_subject ON exams (subject_id);
CREATE INDEX idx_exams_status ON exams (status);

CREATE TRIGGER set_updated_at_exams
    BEFORE UPDATE ON exams
    FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();
