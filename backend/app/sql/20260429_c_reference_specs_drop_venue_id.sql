-- reference_specs.venue_id is a legacy NOT NULL column not present in the ORM model.
-- The relationship is inverted: venues.reference_spec_id → reference_specs.id.
ALTER TABLE reference_specs DROP CONSTRAINT IF EXISTS reference_specs_venue_id_fkey;
ALTER TABLE reference_specs DROP COLUMN IF EXISTS venue_id;
