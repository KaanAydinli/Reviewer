-- venues.template_id is only set when a venue is created from a template.
-- Manual venue creation leaves it null, so the NOT NULL constraint must be dropped.
ALTER TABLE venues ALTER COLUMN template_id DROP NOT NULL;
