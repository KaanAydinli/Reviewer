ALTER TABLE templates
    ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'ready', 'failed'));

-- Backfill: templates that already have a local snapshot are ready
UPDATE templates SET status = 'ready' WHERE local_path IS NOT NULL;
