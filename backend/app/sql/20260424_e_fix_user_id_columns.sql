-- analysis_runs.triggered_by and conversion_jobs.triggered_by were BIGINT
-- but store user UUIDs (text). Convert to TEXT.
ALTER TABLE analysis_runs
    ALTER COLUMN triggered_by TYPE TEXT USING triggered_by::TEXT;

ALTER TABLE conversion_jobs
    ALTER COLUMN triggered_by TYPE TEXT USING triggered_by::TEXT;
