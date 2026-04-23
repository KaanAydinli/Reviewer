-- Enable UUID extension
create extension if not exists "pgcrypto";

--------------------------------------------------
-- EMAIL LOG TABLE
--------------------------------------------------
create table if not exists emails (
  id uuid primary key default gen_random_uuid(),

  to_email text not null,
  subject text not null,
  message text not null,

  status text check (status in ('sent', 'failed')),

  error text,

  created_at timestamp default now()
);

--------------------------------------------------
-- NOTIFICATIONS TABLE
--------------------------------------------------
create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),

  user_id text not null,
  type text not null, -- email / system / warning vs.

  message text not null,

  is_read boolean default false,
  is_important boolean default false,

  created_at timestamp default now()
);

--------------------------------------------------
-- SCORE TABLE
--------------------------------------------------

create table if not exists scores (
  id uuid primary key default gen_random_uuid(),
  lab_id text not null,
  user_id text not null,
  role text not null check (role in ('author', 'reviewer')),
  points int not null check (points >= 0),
  reason text not null,
  created_at timestamptz default now()
);


--------------------------------------------------
-- LAB MANAGEMENT TABLES
--------------------------------------------------

create table if not exists lab_management_labs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  definition text not null,
  host_id uuid not null,
  host_display_name text not null,
  invite_code text not null unique,
  created_at timestamptz default now()
);

create table if not exists lab_management_memberships (
  user_id uuid not null,
  lab_id uuid not null references lab_management_labs(id) on delete cascade,
  display_name text not null,
  joined_at timestamptz default now(),
  primary key (user_id, lab_id)
);


--------------------------------------------------
-- OPTIONAL INDEXES (performance için)
--------------------------------------------------

create index if not exists idx_emails_created_at
on emails (created_at);

create index if not exists idx_notifications_user
on notifications (user_id);

create index if not exists idx_notifications_read
on notifications (is_read);

create index if not exists idx_scores_lab_id
on scores (lab_id);

create index if not exists idx_scores_user_id
on scores (user_id);

create index if not exists idx_scores_created_at
on scores (created_at);

create index if not exists idx_scores_lab_user
on scores (lab_id, user_id);

create unique index if not exists idx_labs_name_lower_unique
on lab_management_labs ((lower(name)));

create index if not exists idx_labs_host_id
on lab_management_labs (host_id);

create index if not exists idx_labs_invite_code
on lab_management_labs (invite_code);

create index if not exists idx_memberships_lab_id
on lab_management_memberships (lab_id);

create index if not exists idx_memberships_user_id
on lab_management_memberships (user_id);

create index if not exists idx_memberships_joined_at
on lab_management_memberships (joined_at);