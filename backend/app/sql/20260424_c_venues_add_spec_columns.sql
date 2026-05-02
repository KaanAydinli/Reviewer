-- Add format_spec_id and reference_spec_id to venues (skipped by IF NOT EXISTS on original table)
ALTER TABLE venues
    ADD COLUMN IF NOT EXISTS format_spec_id BIGINT REFERENCES format_specs (id),
    ADD COLUMN IF NOT EXISTS reference_spec_id BIGINT REFERENCES reference_specs (id);
