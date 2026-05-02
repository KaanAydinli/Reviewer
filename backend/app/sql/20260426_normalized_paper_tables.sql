--------------------------------------------------
-- NORMALIZED PAPER SERVICE TABLES
--
-- Replaces the single jsonb `payload` column on paper_service_papers and
-- paper_service_calendar_events with a proper relational schema. The legacy
-- jsonb tables are intentionally left intact so paper_repository.py can do a
-- one-time migration of existing rows on first load.
--------------------------------------------------

create table if not exists paper_service_paper_records (
  id text primary key,
  lab_id text,
  title text not null default '',
  status text not null default 'draft',
  overleaf_url text,
  overleaf_invite_url text,
  abstract text,
  deadline_date date,
  response_deadline date,
  response_deadline_set_at text,
  review_started_at text,
  round int not null default 1,
  ai_review_done boolean not null default false,
  reference_check_done boolean not null default false,
  format_check_done boolean not null default false,
  reviewer_review_done boolean not null default false,
  main_paper_id text,
  venue_id bigint,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists paper_service_paper_authors (
  paper_id text not null references paper_service_paper_records(id) on delete cascade,
  position int not null,
  user_id text,
  display_name text,
  primary key (paper_id, position)
);

create table if not exists paper_service_paper_reviewers (
  paper_id text not null references paper_service_paper_records(id) on delete cascade,
  reviewer_id text not null,
  status text not null default 'active' check (status in ('active','declined','past_round')),
  assigned_at date,
  deadline_date date,
  completed boolean not null default false,
  round int not null default 1,
  primary key (paper_id, reviewer_id)
);

create table if not exists paper_service_paper_reviewer_requests (
  paper_id text not null references paper_service_paper_records(id) on delete cascade,
  reviewer_id text not null,
  type text not null,
  reason text,
  requested_date date,
  status text not null,
  created_at timestamptz default now(),
  primary key (paper_id, reviewer_id)
);

create table if not exists paper_service_paper_author_submission_requests (
  paper_id text primary key references paper_service_paper_records(id) on delete cascade,
  requested_by_user_id text,
  requested_by_name text,
  status text not null,
  requested_at text,
  resolved_at text
);

create table if not exists paper_service_paper_past_rounds (
  paper_id text not null references paper_service_paper_records(id) on delete cascade,
  round int not null,
  reviewer_id text not null,
  primary key (paper_id, round, reviewer_id)
);

create table if not exists paper_service_calendar_event_records (
  id text primary key,
  title text not null default '',
  event_date date,
  type text,
  color text,
  paper_id text,
  reviewer_id text,
  description text,
  range_start date,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists idx_paper_records_lab_id
on paper_service_paper_records (lab_id);

create index if not exists idx_paper_records_status
on paper_service_paper_records (status);

create index if not exists idx_paper_records_deadline
on paper_service_paper_records (deadline_date);

create index if not exists idx_paper_authors_user
on paper_service_paper_authors (user_id);

create index if not exists idx_paper_reviewers_reviewer
on paper_service_paper_reviewers (reviewer_id);

create index if not exists idx_paper_reviewers_status
on paper_service_paper_reviewers (paper_id, status);

create index if not exists idx_calendar_event_records_paper
on paper_service_calendar_event_records (paper_id);

create index if not exists idx_calendar_event_records_reviewer
on paper_service_calendar_event_records (reviewer_id);

create index if not exists idx_calendar_event_records_date
on paper_service_calendar_event_records (event_date);
