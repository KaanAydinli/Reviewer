-- Drops the old papers table if it has text/uuid ids (incompatible with the
-- paper analysis schema which expects BIGSERIAL). Safe to run on a fresh DB
-- where the table doesn't exist yet.

DO $$
DECLARE
    id_type text;
BEGIN
    SELECT data_type INTO id_type
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'papers' AND column_name = 'id'
    LIMIT 1;

    IF id_type IS NULL THEN
        RETURN; -- table doesn't exist, nothing to do
    END IF;

    IF id_type IN ('text', 'uuid', 'character varying') THEN
        DROP TABLE IF EXISTS papers CASCADE;
    END IF;
END
$$;
