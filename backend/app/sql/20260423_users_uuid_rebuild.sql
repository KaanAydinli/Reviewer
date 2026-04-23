-- Rebuild users so its id column is uuid (the legacy alembic table used
-- bigint). Dependent tables (notifications, scores, lab_management_*)
-- reference users(id), but their rows are orphaned after the legacy
-- users table was emptied, and some of their user_id columns are text
-- instead of uuid. Clear those orphans and normalize column types so
-- the schema matches schema.sql.

alter table if exists notifications              drop constraint if exists notifications_user_id_fkey;
alter table if exists scores                     drop constraint if exists scores_user_id_fkey;
alter table if exists scores                     drop constraint if exists scores_lab_id_fkey;
alter table if exists lab_management_labs        drop constraint if exists lab_management_labs_host_id_fkey;
alter table if exists lab_management_memberships drop constraint if exists lab_management_memberships_user_id_fkey;
alter table if exists lab_management_memberships drop constraint if exists lab_management_memberships_lab_id_fkey;

truncate table
  lab_management_memberships,
  lab_management_labs,
  scores,
  notifications;

alter table if exists notifications
  alter column user_id type uuid using user_id::uuid;

alter table if exists scores
  alter column user_id type uuid using user_id::uuid,
  alter column lab_id  type uuid using lab_id::uuid;

alter table if exists lab_management_labs
  alter column id      type uuid using id::uuid,
  alter column host_id type uuid using host_id::uuid;

alter table if exists lab_management_memberships
  alter column user_id type uuid using user_id::uuid,
  alter column lab_id  type uuid using lab_id::uuid;

drop table if exists users cascade;

create table users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  password_hash text not null,
  display_name text,
  created_at timestamptz default now()
);

create index if not exists idx_users_email on users (email);

alter table if exists notifications
  add constraint notifications_user_id_fkey
  foreign key (user_id) references users(id) on delete cascade;

alter table if exists scores
  add constraint scores_user_id_fkey
  foreign key (user_id) references users(id) on delete cascade;

alter table if exists scores
  add constraint scores_lab_id_fkey
  foreign key (lab_id) references lab_management_labs(id) on delete cascade;

alter table if exists lab_management_labs
  add constraint lab_management_labs_host_id_fkey
  foreign key (host_id) references users(id) on delete cascade;

alter table if exists lab_management_memberships
  add constraint lab_management_memberships_user_id_fkey
  foreign key (user_id) references users(id) on delete cascade;

alter table if exists lab_management_memberships
  add constraint lab_management_memberships_lab_id_fkey
  foreign key (lab_id) references lab_management_labs(id) on delete cascade;
