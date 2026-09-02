-- Migration: Add exam scheduling fields (date, duration, term)
-- These appear on the printed OMR sheet header

ALTER TABLE exams
    ADD COLUMN IF NOT EXISTS exam_date     DATE,
    ADD COLUMN IF NOT EXISTS duration_mins INTEGER CHECK (duration_mins > 0),
    ADD COLUMN IF NOT EXISTS term          TEXT CHECK (term IN ('First Term', 'Second Term', 'Third Term'));
