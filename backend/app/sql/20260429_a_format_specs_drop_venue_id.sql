-- format_specs.venue_id is a legacy NOT NULL column from the original DDL.
-- The relationship is inverted: venues.format_spec_id → format_specs.id.
-- The ORM model never sets venue_id, so every insert fails the NOT NULL constraint.
ALTER TABLE format_specs DROP CONSTRAINT IF EXISTS format_specs_venue_id_fkey;
ALTER TABLE format_specs DROP COLUMN IF EXISTS venue_id;
