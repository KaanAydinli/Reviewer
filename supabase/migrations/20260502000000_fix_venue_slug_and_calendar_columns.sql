-- Fix 1: Replace global venues_slug_key with per-scope uniqueness.
--   - System venues (lab_id IS NULL): slug must be globally unique.
--   - Lab venues: slug must be unique within the same lab.

-- Drop the old global unique constraint (created by unique=True on the column).
alter table venues drop constraint if exists venues_slug_key;

-- Partial unique index for system venues.
create unique index if not exists venues_slug_system_uidx
    on venues (slug)
    where lab_id is null;

-- Composite unique constraint for lab venues.
-- Using a partial index (not a table constraint) so NULL lab_id rows are excluded.
create unique index if not exists venues_slug_lab_uidx
    on venues (slug, lab_id)
    where lab_id is not null;

-- Fix 2: Add missing paper_deadline column to paper_reviews_meta.
--   The calendar service selects paper_deadline alongside global_deadline.
alter table paper_reviews_meta
    add column if not exists paper_deadline date;
