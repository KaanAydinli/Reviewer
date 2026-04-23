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