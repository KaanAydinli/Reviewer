-- format_specs: rename template_id → source_template_id (ORM name), guard if already done
DO $$ BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'format_specs' AND column_name = 'template_id'
    ) THEN
        ALTER TABLE format_specs RENAME COLUMN template_id TO source_template_id;
    END IF;
END $$;

-- add lab_id for scoping (format_specs and reference_specs)
ALTER TABLE format_specs
    ADD COLUMN IF NOT EXISTS lab_id BIGINT REFERENCES lab_management_labs (id);

ALTER TABLE reference_specs
    ADD COLUMN IF NOT EXISTS lab_id BIGINT REFERENCES lab_management_labs (id);

-- back-fill lab_id from their attached venue's created_by
UPDATE format_specs fs
SET lab_id = v.created_by
FROM venues v
WHERE v.format_spec_id = fs.id AND fs.lab_id IS NULL;

UPDATE reference_specs rs
SET lab_id = v.created_by
FROM venues v
WHERE v.reference_spec_id = rs.id AND rs.lab_id IS NULL;
