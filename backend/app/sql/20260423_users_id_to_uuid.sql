-- Converts users.id from bigint to uuid and updates all FK columns that
-- reference it. Guards against running twice (skips if already uuid).

DO $$
DECLARE
    id_type text;
BEGIN
    SELECT data_type INTO id_type
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'id'
    LIMIT 1;

    IF id_type IS NULL OR id_type = 'uuid' THEN
        RETURN;
    END IF;

    CREATE TEMP TABLE _users_uuid_map (
        old_id text PRIMARY KEY,
        new_id uuid NOT NULL
    ) ON COMMIT DROP;

    INSERT INTO _users_uuid_map (old_id, new_id)
    SELECT id::text, gen_random_uuid() FROM users;

    -- notifications.user_id
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'notifications' AND column_name = 'user_id') THEN
        ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_user_id_fkey;
        ALTER TABLE notifications ALTER COLUMN user_id TYPE text USING user_id::text;
        DELETE FROM notifications WHERE user_id NOT IN (SELECT old_id FROM _users_uuid_map);
        UPDATE notifications n SET user_id = m.new_id::text FROM _users_uuid_map m WHERE n.user_id = m.old_id;
        ALTER TABLE notifications ALTER COLUMN user_id TYPE uuid USING user_id::uuid;
    END IF;

    -- scores.user_id
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'scores' AND column_name = 'user_id') THEN
        ALTER TABLE scores DROP CONSTRAINT IF EXISTS scores_user_id_fkey;
        ALTER TABLE scores ALTER COLUMN user_id TYPE text USING user_id::text;
        DELETE FROM scores WHERE user_id NOT IN (SELECT old_id FROM _users_uuid_map);
        UPDATE scores s SET user_id = m.new_id::text FROM _users_uuid_map m WHERE s.user_id = m.old_id;
        ALTER TABLE scores ALTER COLUMN user_id TYPE uuid USING user_id::uuid;
    END IF;

    -- lab_management_labs.host_id
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'lab_management_labs' AND column_name = 'host_id') THEN
        ALTER TABLE lab_management_labs DROP CONSTRAINT IF EXISTS lab_management_labs_host_id_fkey;
        ALTER TABLE lab_management_labs ALTER COLUMN host_id TYPE text USING host_id::text;
        DELETE FROM lab_management_labs WHERE host_id NOT IN (SELECT old_id FROM _users_uuid_map);
        UPDATE lab_management_labs l SET host_id = m.new_id::text FROM _users_uuid_map m WHERE l.host_id = m.old_id;
        ALTER TABLE lab_management_labs ALTER COLUMN host_id TYPE uuid USING host_id::uuid;
    END IF;

    -- lab_management_memberships.user_id
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'lab_management_memberships' AND column_name = 'user_id') THEN
        ALTER TABLE lab_management_memberships DROP CONSTRAINT IF EXISTS lab_management_memberships_user_id_fkey;
        ALTER TABLE lab_management_memberships ALTER COLUMN user_id TYPE text USING user_id::text;
        DELETE FROM lab_management_memberships WHERE user_id NOT IN (SELECT old_id FROM _users_uuid_map);
        UPDATE lab_management_memberships mb SET user_id = m.new_id::text FROM _users_uuid_map m WHERE mb.user_id = m.old_id;
        ALTER TABLE lab_management_memberships ALTER COLUMN user_id TYPE uuid USING user_id::uuid;
    END IF;

    -- Convert users.id itself
    ALTER TABLE users ALTER COLUMN id DROP DEFAULT;
    ALTER TABLE users ALTER COLUMN id TYPE text USING id::text;
    UPDATE users u SET id = m.new_id::text FROM _users_uuid_map m WHERE u.id = m.old_id;
    ALTER TABLE users ALTER COLUMN id TYPE uuid USING id::uuid;
    ALTER TABLE users ALTER COLUMN id SET DEFAULT gen_random_uuid();

    -- Re-add FK constraints
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'notifications' AND column_name = 'user_id') THEN
        ALTER TABLE notifications ADD CONSTRAINT notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'scores' AND column_name = 'user_id') THEN
        ALTER TABLE scores ADD CONSTRAINT scores_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'lab_management_labs' AND column_name = 'host_id') THEN
        ALTER TABLE lab_management_labs ADD CONSTRAINT lab_management_labs_host_id_fkey FOREIGN KEY (host_id) REFERENCES users(id) ON DELETE CASCADE;
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'lab_management_memberships' AND column_name = 'user_id') THEN
        ALTER TABLE lab_management_memberships ADD CONSTRAINT lab_management_memberships_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
    END IF;

END
$$;
