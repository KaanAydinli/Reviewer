-- Drop all FK constraints referencing labs.id
ALTER TABLE templates    DROP CONSTRAINT IF EXISTS templates_created_by_fkey;
ALTER TABLE venues       DROP CONSTRAINT IF EXISTS venues_created_by_fkey;
ALTER TABLE main_papers  DROP CONSTRAINT IF EXISTS main_papers_lab_id_fkey;
ALTER TABLE papers       DROP CONSTRAINT IF EXISTS papers_lab_id_fkey;
ALTER TABLE format_specs DROP CONSTRAINT IF EXISTS format_specs_lab_id_fkey;
ALTER TABLE reference_specs DROP CONSTRAINT IF EXISTS reference_specs_lab_id_fkey;

-- Alter labs.id to TEXT
ALTER TABLE lab_management_labs ALTER COLUMN id TYPE TEXT USING id::TEXT;
ALTER TABLE lab_management_labs ALTER COLUMN id DROP DEFAULT;

-- Alter all referencing columns to TEXT
ALTER TABLE templates    ALTER COLUMN created_by   TYPE TEXT USING created_by::TEXT;
ALTER TABLE venues       ALTER COLUMN created_by   TYPE TEXT USING created_by::TEXT;
ALTER TABLE main_papers  ALTER COLUMN lab_id        TYPE TEXT USING lab_id::TEXT;
ALTER TABLE papers       ALTER COLUMN lab_id        TYPE TEXT USING lab_id::TEXT;
ALTER TABLE format_specs    ALTER COLUMN lab_id     TYPE TEXT USING lab_id::TEXT;
ALTER TABLE reference_specs ALTER COLUMN lab_id     TYPE TEXT USING lab_id::TEXT;

-- Re-add FK constraints only where the labs table is actually authoritative
-- templates.created_by and venues.created_by reference the lab service's labs,
-- which is a separate system — no FK constraint there.
ALTER TABLE main_papers     ADD CONSTRAINT main_papers_lab_id_fkey      FOREIGN KEY (lab_id) REFERENCES lab_management_labs (id);
ALTER TABLE papers          ADD CONSTRAINT papers_lab_id_fkey           FOREIGN KEY (lab_id) REFERENCES lab_management_labs (id);
ALTER TABLE format_specs    ADD CONSTRAINT format_specs_lab_id_fkey     FOREIGN KEY (lab_id) REFERENCES lab_management_labs (id);
ALTER TABLE reference_specs ADD CONSTRAINT reference_specs_lab_id_fkey  FOREIGN KEY (lab_id) REFERENCES lab_management_labs (id);
