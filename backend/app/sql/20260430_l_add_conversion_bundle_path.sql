ALTER TABLE conversion_jobs
ADD COLUMN IF NOT EXISTS output_bundle_path TEXT;
