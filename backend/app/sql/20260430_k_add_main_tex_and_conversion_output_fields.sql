ALTER TABLE papers
ADD COLUMN IF NOT EXISTS main_tex_path TEXT;

ALTER TABLE conversion_jobs
ADD COLUMN IF NOT EXISTS output_main_tex_path TEXT;
