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
-- USERS TABLE
--------------------------------------------------
create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  password_hash text not null,
  display_name text,
  university text,
  photo_url text,
  language text default 'English',
  region text default 'GMT+3 (Istanbul)',
  created_at timestamptz default now()
);

create table if not exists admins (
  user_id uuid primary key references users(id) on delete cascade,
  created_at timestamptz default now()
);

create table if not exists host_candidates (
  user_id uuid primary key references users(id) on delete cascade,
  created_at timestamptz default now()
);

--------------------------------------------------
-- NOTIFICATIONS TABLE
--------------------------------------------------
create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),

  user_id uuid not null references users(id) on delete cascade,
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
  lab_id uuid not null,
  user_id uuid not null references users(id) on delete cascade,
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
  host_id uuid not null references users(id) on delete cascade,
  host_display_name text not null,
  invite_code text not null unique,
  created_at timestamptz default now()
);

create table if not exists lab_management_memberships (
  user_id uuid not null references users(id) on delete cascade,
  lab_id uuid not null references lab_management_labs(id) on delete cascade,
  display_name text not null,
  joined_at timestamptz default now(),
  primary key (user_id, lab_id)
);

alter table if exists scores
  drop constraint if exists scores_lab_id_fkey;

alter table if exists scores
  add constraint scores_lab_id_fkey
  foreign key (lab_id) references lab_management_labs(id) on delete cascade;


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

create index if not exists idx_users_email
on users (email);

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

--------------------------------------------------
-- PAPER STATE TABLES (legacy — superseded by 20260429_paper_review_v2.sql)
--
-- The current paper review schema lives in:
--   20260429_paper_review_v2.sql
-- That migration drops the paper_service_* tables defined below
-- and replaces them with: papers, paper_authors, paper_reviewers,
-- paper_reviewer_requests, paper_reviews_meta, review_ratings,
-- paper_activity (and the advance_to_review_done() function).
-- The legacy CREATE statements are retained here only for
-- historical record on fresh installs that haven't applied the
-- v2 migration yet.
--------------------------------------------------

create table if not exists paper_service_papers (
  id uuid primary key default gen_random_uuid(),
  payload jsonb not null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists paper_service_calendar_events (
  id uuid primary key default gen_random_uuid(),
  payload jsonb not null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table paper_service_papers
add column if not exists created_at timestamptz default now();

alter table paper_service_papers
add column if not exists updated_at timestamptz default now();

alter table paper_service_calendar_events
add column if not exists created_at timestamptz default now();

alter table paper_service_calendar_events
add column if not exists updated_at timestamptz default now();

alter table paper_service_papers
alter column id type uuid
using (
  case
    when id::text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then id::uuid
    else gen_random_uuid()
  end
);

alter table paper_service_papers
alter column id set default gen_random_uuid();

alter table paper_service_calendar_events
alter column id type uuid
using (
  case
    when id::text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then id::uuid
    else gen_random_uuid()
  end
);

alter table paper_service_calendar_events
alter column id set default gen_random_uuid();

create index if not exists idx_papers_updated_at
on paper_service_papers (updated_at);

create index if not exists idx_calendar_events_updated_at
on paper_service_calendar_events (updated_at);

--------------------------------------------------
-- OPTIONAL COMPAT MIGRATION: paper_analysis main_papers id -> uuid
--------------------------------------------------

do $$
declare
  id_type text;
begin
  if to_regclass('public.main_papers') is not null then
    select data_type into id_type
    from information_schema.columns
    where table_schema = 'public' and table_name = 'main_papers' and column_name = 'id'
    limit 1;

    if id_type = 'uuid' then
      return;
    end if;

    drop table if exists _main_paper_uuid_map;
    create temporary table _main_paper_uuid_map (
      old_id text primary key,
      new_id uuid not null
    ) on commit drop;

    insert into _main_paper_uuid_map (old_id, new_id)
    select id::text, gen_random_uuid() from main_papers;

    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'main_paper_authors' and column_name = 'main_paper_id'
    ) then
      alter table main_paper_authors drop constraint if exists main_paper_authors_main_paper_id_fkey;
      alter table main_paper_authors alter column main_paper_id type text using main_paper_id::text;
      update main_paper_authors a
      set main_paper_id = m.new_id::text
      from _main_paper_uuid_map m
      where a.main_paper_id = m.old_id;
      alter table main_paper_authors alter column main_paper_id type uuid using main_paper_id::uuid;
    end if;

    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'papers' and column_name = 'main_paper_id'
    ) then
      alter table papers drop constraint if exists papers_main_paper_id_fkey;
      alter table papers alter column main_paper_id type text using main_paper_id::text;
      update papers p
      set main_paper_id = m.new_id::text
      from _main_paper_uuid_map m
      where p.main_paper_id = m.old_id;
      alter table papers alter column main_paper_id type uuid using main_paper_id::uuid;
    end if;

    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'review_invitations' and column_name = 'main_paper_id'
    ) then
      alter table review_invitations drop constraint if exists review_invitations_main_paper_id_fkey;
      alter table review_invitations alter column main_paper_id type text using main_paper_id::text;
      update review_invitations r
      set main_paper_id = m.new_id::text
      from _main_paper_uuid_map m
      where r.main_paper_id = m.old_id;
      alter table review_invitations alter column main_paper_id type uuid using main_paper_id::uuid;
    end if;

    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'main_paper_reviewers' and column_name = 'main_paper_id'
    ) then
      alter table main_paper_reviewers drop constraint if exists main_paper_reviewers_main_paper_id_fkey;
      alter table main_paper_reviewers alter column main_paper_id type text using main_paper_id::text;
      update main_paper_reviewers r
      set main_paper_id = m.new_id::text
      from _main_paper_uuid_map m
      where r.main_paper_id = m.old_id;
      alter table main_paper_reviewers alter column main_paper_id type uuid using main_paper_id::uuid;
    end if;

    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'main_paper_pipelines' and column_name = 'main_paper_id'
    ) then
      alter table main_paper_pipelines drop constraint if exists main_paper_pipelines_main_paper_id_fkey;
      alter table main_paper_pipelines alter column main_paper_id type text using main_paper_id::text;
      update main_paper_pipelines p
      set main_paper_id = m.new_id::text
      from _main_paper_uuid_map m
      where p.main_paper_id = m.old_id;
      alter table main_paper_pipelines alter column main_paper_id type uuid using main_paper_id::uuid;
    end if;

    alter table main_papers alter column id type text using id::text;
    update main_papers mp
    set id = m.new_id::text
    from _main_paper_uuid_map m
    where mp.id = m.old_id;
    alter table main_papers alter column id drop default;
    alter table main_papers alter column id type uuid using id::uuid;
    alter table main_papers alter column id set default gen_random_uuid();

    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'main_paper_authors' and column_name = 'main_paper_id'
    ) then
      alter table main_paper_authors
        add constraint main_paper_authors_main_paper_id_fkey
        foreign key (main_paper_id) references main_papers(id);
    end if;

    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'papers' and column_name = 'main_paper_id'
    ) then
      alter table papers
        add constraint papers_main_paper_id_fkey
        foreign key (main_paper_id) references main_papers(id);
    end if;

    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'review_invitations' and column_name = 'main_paper_id'
    ) then
      alter table review_invitations
        add constraint review_invitations_main_paper_id_fkey
        foreign key (main_paper_id) references main_papers(id);
    end if;

    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'main_paper_reviewers' and column_name = 'main_paper_id'
    ) then
      alter table main_paper_reviewers
        add constraint main_paper_reviewers_main_paper_id_fkey
        foreign key (main_paper_id) references main_papers(id);
    end if;

    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'main_paper_pipelines' and column_name = 'main_paper_id'
    ) then
      alter table main_paper_pipelines
        add constraint main_paper_pipelines_main_paper_id_fkey
        foreign key (main_paper_id) references main_papers(id);
    end if;
  end if;
end
$$;
