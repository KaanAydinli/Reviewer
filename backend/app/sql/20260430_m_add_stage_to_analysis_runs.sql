-- Add stage tracking to analysis_runs (mirrors conversion_jobs.result_json["stage"])
ALTER TABLE analysis_runs
    ADD COLUMN IF NOT EXISTS stage VARCHAR(100);
