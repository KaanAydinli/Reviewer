-- Repoint all lab_id columns from the paper-analysis "labs" table to lab_management_labs.
-- Casts TEXT lab_id columns to UUID to match lab_management_labs.id (UUID type),
-- then re-adds FK constraints.

-- Step 1: Drop all stale FK constraints referencing the old "labs" table
ALTER TABLE main_papers     DROP CONSTRAINT IF EXISTS main_papers_lab_id_fkey;
ALTER TABLE papers          DROP CONSTRAINT IF EXISTS papers_lab_id_fkey;
ALTER TABLE format_specs    DROP CONSTRAINT IF EXISTS format_specs_lab_id_fkey;
ALTER TABLE reference_specs DROP CONSTRAINT IF EXISTS reference_specs_lab_id_fkey;
ALTER TABLE venues          DROP CONSTRAINT IF EXISTS venues_lab_id_fkey;
ALTER TABLE templates       DROP CONSTRAINT IF EXISTS templates_created_by_fkey;
ALTER TABLE venues          DROP CONSTRAINT IF EXISTS venues_created_by_fkey;

-- Step 2: Add venues.lab_id column if it doesn't exist yet (from previous migration)
ALTER TABLE venues ADD COLUMN IF NOT EXISTS lab_id TEXT;

-- Step 3: Cast all lab_id columns from TEXT to UUID
ALTER TABLE main_papers     ALTER COLUMN lab_id TYPE UUID USING NULLIF(lab_id, '')::UUID;
ALTER TABLE papers          ALTER COLUMN lab_id TYPE UUID USING NULLIF(lab_id, '')::UUID;
ALTER TABLE format_specs    ALTER COLUMN lab_id TYPE UUID USING NULLIF(lab_id, '')::UUID;
ALTER TABLE reference_specs ALTER COLUMN lab_id TYPE UUID USING NULLIF(lab_id, '')::UUID;
ALTER TABLE venues          ALTER COLUMN lab_id TYPE UUID USING NULLIF(lab_id, '')::UUID;

-- Step 4: Re-add FK constraints pointing to lab_management_labs
ALTER TABLE main_papers     ADD CONSTRAINT main_papers_lab_id_fkey      FOREIGN KEY (lab_id) REFERENCES lab_management_labs(id);
ALTER TABLE papers          ADD CONSTRAINT papers_lab_id_fkey           FOREIGN KEY (lab_id) REFERENCES lab_management_labs(id);
ALTER TABLE format_specs    ADD CONSTRAINT format_specs_lab_id_fkey     FOREIGN KEY (lab_id) REFERENCES lab_management_labs(id);
ALTER TABLE reference_specs ADD CONSTRAINT reference_specs_lab_id_fkey  FOREIGN KEY (lab_id) REFERENCES lab_management_labs(id);
ALTER TABLE venues          ADD CONSTRAINT venues_lab_id_fkey           FOREIGN KEY (lab_id) REFERENCES lab_management_labs(id);
