-- Drop the legacy institution and research_area columns from users.
-- The new onboarding only captures Name, University, Photo, so these
-- fields are no longer needed.
ALTER TABLE users DROP COLUMN IF EXISTS institution;
ALTER TABLE users DROP COLUMN IF EXISTS research_area;
