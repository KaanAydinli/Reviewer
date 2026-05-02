-- Migrate paper_analysis paper identifiers from BIGINT to UUID.
--
-- This keeps analysis_runs/conversion_jobs primary keys as BIGSERIAL, but
-- rewrites every foreign key that points at papers.id.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $migration$
DECLARE
  paper_id_type text;
BEGIN
  SELECT data_type
  INTO paper_id_type
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'papers'
    AND column_name = 'id'
  LIMIT 1;

  IF paper_id_type = 'uuid' THEN
    RETURN;
  END IF;

  EXECUTE 'ALTER TABLE papers ADD COLUMN IF NOT EXISTS id_uuid UUID';
  EXECUTE 'UPDATE papers SET id_uuid = gen_random_uuid() WHERE id_uuid IS NULL';
  EXECUTE 'CREATE UNIQUE INDEX IF NOT EXISTS idx_papers_id_uuid_tmp ON papers (id_uuid)';

  EXECUTE 'ALTER TABLE analysis_runs ADD COLUMN IF NOT EXISTS paper_id_uuid UUID';
  EXECUTE $sql$
    UPDATE analysis_runs ar
    SET paper_id_uuid = p.id_uuid
    FROM papers p
    WHERE ar.paper_id::text = p.id::text
      AND ar.paper_id_uuid IS NULL
  $sql$;

  EXECUTE 'ALTER TABLE conversion_jobs ADD COLUMN IF NOT EXISTS paper_id_uuid UUID';
  EXECUTE $sql$
    UPDATE conversion_jobs cj
    SET paper_id_uuid = p.id_uuid
    FROM papers p
    WHERE cj.paper_id::text = p.id::text
      AND cj.paper_id_uuid IS NULL
  $sql$;

  EXECUTE 'ALTER TABLE conversion_jobs ADD COLUMN IF NOT EXISTS output_paper_id_uuid UUID';
  EXECUTE $sql$
    UPDATE conversion_jobs cj
    SET output_paper_id_uuid = p.id_uuid
    FROM papers p
    WHERE cj.output_paper_id::text = p.id::text
      AND cj.output_paper_id IS NOT NULL
      AND cj.output_paper_id_uuid IS NULL
  $sql$;

  EXECUTE 'ALTER TABLE user_notifications ADD COLUMN IF NOT EXISTS paper_id_uuid UUID';
  EXECUTE $sql$
    UPDATE user_notifications un
    SET paper_id_uuid = p.id_uuid
    FROM papers p
    WHERE un.paper_id::text = p.id::text
      AND un.paper_id IS NOT NULL
      AND un.paper_id_uuid IS NULL
  $sql$;

  EXECUTE 'ALTER TABLE analysis_runs DROP CONSTRAINT IF EXISTS analysis_runs_paper_id_fkey';
  EXECUTE 'ALTER TABLE conversion_jobs DROP CONSTRAINT IF EXISTS conversion_jobs_paper_id_fkey';
  EXECUTE 'ALTER TABLE conversion_jobs DROP CONSTRAINT IF EXISTS conversion_jobs_output_paper_id_fkey';
  EXECUTE 'ALTER TABLE user_notifications DROP CONSTRAINT IF EXISTS user_notifications_paper_id_fkey';
  EXECUTE 'ALTER TABLE papers DROP CONSTRAINT IF EXISTS papers_pkey';

  EXECUTE 'ALTER TABLE papers DROP COLUMN id';
  EXECUTE 'ALTER TABLE papers RENAME COLUMN id_uuid TO id';
  EXECUTE 'ALTER TABLE papers ALTER COLUMN id SET NOT NULL';
  EXECUTE 'ALTER TABLE papers ALTER COLUMN id SET DEFAULT gen_random_uuid()';
  EXECUTE 'ALTER TABLE papers ADD CONSTRAINT papers_pkey PRIMARY KEY (id)';
  EXECUTE 'DROP INDEX IF EXISTS idx_papers_id_uuid_tmp';

  EXECUTE 'ALTER TABLE analysis_runs DROP COLUMN paper_id';
  EXECUTE 'ALTER TABLE analysis_runs RENAME COLUMN paper_id_uuid TO paper_id';
  EXECUTE 'ALTER TABLE analysis_runs ALTER COLUMN paper_id SET NOT NULL';

  EXECUTE 'ALTER TABLE conversion_jobs DROP COLUMN paper_id';
  EXECUTE 'ALTER TABLE conversion_jobs RENAME COLUMN paper_id_uuid TO paper_id';
  EXECUTE 'ALTER TABLE conversion_jobs ALTER COLUMN paper_id SET NOT NULL';

  EXECUTE 'ALTER TABLE conversion_jobs DROP COLUMN output_paper_id';
  EXECUTE 'ALTER TABLE conversion_jobs RENAME COLUMN output_paper_id_uuid TO output_paper_id';

  EXECUTE 'ALTER TABLE user_notifications DROP COLUMN paper_id';
  EXECUTE 'ALTER TABLE user_notifications RENAME COLUMN paper_id_uuid TO paper_id';

  EXECUTE 'ALTER TABLE analysis_runs ADD CONSTRAINT analysis_runs_paper_id_fkey FOREIGN KEY (paper_id) REFERENCES papers(id)';
  EXECUTE 'ALTER TABLE conversion_jobs ADD CONSTRAINT conversion_jobs_paper_id_fkey FOREIGN KEY (paper_id) REFERENCES papers(id)';
  EXECUTE 'ALTER TABLE conversion_jobs ADD CONSTRAINT conversion_jobs_output_paper_id_fkey FOREIGN KEY (output_paper_id) REFERENCES papers(id)';
  EXECUTE 'ALTER TABLE user_notifications ADD CONSTRAINT user_notifications_paper_id_fkey FOREIGN KEY (paper_id) REFERENCES papers(id)';
END
$migration$ LANGUAGE plpgsql;
