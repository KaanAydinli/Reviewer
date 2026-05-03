-- Adds an `is_system` flag to users and seeds the synthetic AI Reviewer
-- account that owns AI-issued score rows. Idempotent.

alter table if exists users
  add column if not exists is_system boolean not null default false;

create index if not exists idx_users_is_system on users (is_system) where is_system = true;

-- Synthetic AI rater. Fixed UUID so the application can reference it
-- as a constant. password_hash is a non-bcrypt sentinel so the row
-- can never be authenticated against (the column is NOT NULL).
insert into users (id, email, display_name, password_hash, is_system)
values (
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  'ai@system.local',
  'AI Reviewer',
  '!ai-reviewer-no-login!',
  true
)
on conflict (id) do update
  set display_name  = excluded.display_name,
      is_system     = true,
      password_hash = coalesce(users.password_hash, excluded.password_hash);
