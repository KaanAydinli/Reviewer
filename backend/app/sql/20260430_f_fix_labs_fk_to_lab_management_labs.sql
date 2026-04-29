-- Repoint all lab_id foreign keys from the paper-analysis "labs" table
-- to the correct "lab_management_labs" table owned by the lab management service.

-- Drop old FK constraints referencing labs
ALTER TABLE main_papers     DROP CONSTRAINT IF EXISTS main_papers_lab_id_fkey;
ALTER TABLE papers          DROP CONSTRAINT IF EXISTS papers_lab_id_fkey;
ALTER TABLE format_specs    DROP CONSTRAINT IF EXISTS format_specs_lab_id_fkey;
ALTER TABLE reference_specs DROP CONSTRAINT IF EXISTS reference_specs_lab_id_fkey;
ALTER TABLE venues          DROP CONSTRAINT IF EXISTS venues_lab_id_fkey;
ALTER TABLE templates       DROP CONSTRAINT IF EXISTS templates_created_by_fkey;
ALTER TABLE venues          DROP CONSTRAINT IF EXISTS venues_created_by_fkey;

-- Re-add FK constraints pointing to lab_management_labs
ALTER TABLE main_papers     ADD CONSTRAINT main_papers_lab_id_fkey      FOREIGN KEY (lab_id) REFERENCES lab_management_labs (id);
ALTER TABLE papers          ADD CONSTRAINT papers_lab_id_fkey           FOREIGN KEY (lab_id) REFERENCES lab_management_labs (id);
ALTER TABLE format_specs    ADD CONSTRAINT format_specs_lab_id_fkey     FOREIGN KEY (lab_id) REFERENCES lab_management_labs (id);
ALTER TABLE reference_specs ADD CONSTRAINT reference_specs_lab_id_fkey  FOREIGN KEY (lab_id) REFERENCES lab_management_labs (id);
ALTER TABLE venues          ADD CONSTRAINT venues_lab_id_fkey           FOREIGN KEY (lab_id) REFERENCES lab_management_labs (id);

-- venues.lab_id column: add it if the previous migration ran without the FK
ALTER TABLE venues ADD COLUMN IF NOT EXISTS lab_id VARCHAR(50);
