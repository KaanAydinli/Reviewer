-- Fix triggered_by columns to proper UUID type (FK to users.id)
ALTER TABLE analysis_runs
    ALTER COLUMN triggered_by TYPE UUID USING NULL;

ALTER TABLE conversion_jobs
    ALTER COLUMN triggered_by TYPE UUID USING NULL;
