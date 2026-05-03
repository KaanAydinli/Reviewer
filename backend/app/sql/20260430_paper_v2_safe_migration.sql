-- =============================================================
-- Paper Review v2 — SAFE migration (no data loss)
-- Adds missing columns and tables without dropping existing data.
-- =============================================================

-- Required extensions
create extension if not exists "pgcrypto";

-- -------------------------------------------------------------
-- Enum types (safe — only creates if not already present)
-- -------------------------------------------------------------
do $$ begin
  create type paper_status as enum (
    'WAITING_FOR_REVIEW',
    'REVIEW_IN_PROGRESS',
    'RATE_REVIEWERS',
    'REVIEW_DONE',
    'CITATION_CHECK',
    'AI_REVIEW',
    'AI_CHECKLIST',
    'READY_TO_SUBMIT'
  );
exception when duplicate_object then null;
end $$;

-- If the type already existed (older deployments), add the new value.
do $$ begin
  alter type paper_status add value if not exists 'RATE_REVIEWERS' after 'REVIEW_IN_PROGRESS';
exception when others then null;
end $$;

do $$ begin
  create type reviewer_status as enum (
    'PENDING',
    'COMPLETED',
    'DECLINED',
    'RESCHEDULED'
  );
exception when duplicate_object then null;
end $$;

do $$ begin
  create type reviewer_request_type as enum (
    'DECLINE',
    'RESCHEDULE'
  );
exception when duplicate_object then null;
end $$;

do $$ begin
  create type reviewer_request_status as enum (
    'PENDING',
    'APPROVED',
    'REJECTED'
  );
exception when duplicate_object then null;
end $$;

-- -------------------------------------------------------------
-- papers — add missing columns (keeps existing rows intact)
-- -------------------------------------------------------------
alter table papers add column if not exists round int not null default 1;
alter table papers add column if not exists updated_at timestamptz not null default now();
alter table papers add column if not exists created_by uuid references users(id) on delete set null;

create index if not exists papers_lab_id_idx on papers (lab_id);
create index if not exists papers_status_idx on papers (status);

-- -------------------------------------------------------------
-- paper_authors — create if missing
-- -------------------------------------------------------------
create table if not exists paper_authors (
  id        uuid primary key default gen_random_uuid(),
  paper_id  uuid not null references papers(id) on delete cascade,
  user_id   uuid not null references users(id) on delete cascade,
  unique (paper_id, user_id)
);
create index if not exists paper_authors_paper_idx on paper_authors (paper_id);
create index if not exists paper_authors_user_idx  on paper_authors (user_id);

-- -------------------------------------------------------------
-- paper_reviewers — create if missing
-- -------------------------------------------------------------
create table if not exists paper_reviewers (
  id            uuid primary key default gen_random_uuid(),
  paper_id      uuid not null references papers(id) on delete cascade,
  user_id       uuid not null references users(id) on delete cascade,
  status        text not null default 'PENDING',
  deadline      date,
  assigned_at   timestamptz not null default now(),
  completed_at  timestamptz,
  reason_text   text,
  round         int not null default 1,
  unique (paper_id, user_id, round)
);
create index if not exists paper_reviewers_paper_idx  on paper_reviewers (paper_id);
create index if not exists paper_reviewers_user_idx   on paper_reviewers (user_id);
create index if not exists paper_reviewers_status_idx on paper_reviewers (status);

-- add round column if table existed before but lacked it
alter table paper_reviewers add column if not exists round int not null default 1;

-- -------------------------------------------------------------
-- paper_reviewer_requests — create if missing
-- -------------------------------------------------------------
create table if not exists paper_reviewer_requests (
  id              uuid primary key default gen_random_uuid(),
  reviewer_id     uuid not null references paper_reviewers(id) on delete cascade,
  type            text not null,
  reason          text not null,
  requested_date  date,
  status          text not null default 'PENDING',
  created_at      timestamptz not null default now(),
  resolved_at     timestamptz
);
create index if not exists paper_reviewer_requests_reviewer_idx on paper_reviewer_requests (reviewer_id);
create index if not exists paper_reviewer_requests_status_idx   on paper_reviewer_requests (status);

-- -------------------------------------------------------------
-- paper_reviews_meta — create if missing
-- -------------------------------------------------------------
create table if not exists paper_reviews_meta (
  paper_id              uuid primary key references papers(id) on delete cascade,
  global_deadline       date,
  response_deadline     date,
  venue                 text,
  citation_checked      boolean not null default false,
  ai_review_started_at  timestamptz,
  ai_review_done_at     timestamptz,
  ai_review_error       text,
  checklist_state       jsonb not null default '{}'::jsonb,
  updated_at            timestamptz not null default now()
);

-- add missing columns if table existed before
alter table paper_reviews_meta add column if not exists response_deadline date;
alter table paper_reviews_meta add column if not exists paper_deadline date;

-- -------------------------------------------------------------
-- review_ratings — create if missing
-- -------------------------------------------------------------
create table if not exists review_ratings (
  id           uuid primary key default gen_random_uuid(),
  paper_id     uuid not null references papers(id) on delete cascade,
  reviewer_id  uuid not null references paper_reviewers(id) on delete cascade,
  rater_id     uuid not null references users(id) on delete cascade,
  rating       int  not null check (rating between 1 and 5),
  reason_text  text,
  round        int  not null,
  created_at   timestamptz not null default now(),
  unique (reviewer_id, rater_id, round)
);
create index if not exists review_ratings_paper_idx    on review_ratings (paper_id);
create index if not exists review_ratings_reviewer_idx on review_ratings (reviewer_id);

-- -------------------------------------------------------------
-- paper_activity — create if missing
-- -------------------------------------------------------------
create table if not exists paper_activity (
  id          uuid primary key default gen_random_uuid(),
  paper_id    uuid not null references papers(id) on delete cascade,
  lab_id      uuid not null references lab_management_labs(id) on delete cascade,
  actor_id    uuid references users(id) on delete set null,
  event_type  text not null,
  payload     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists paper_activity_paper_idx on paper_activity (paper_id);
create index if not exists paper_activity_lab_idx   on paper_activity (lab_id, created_at desc);

-- -------------------------------------------------------------
-- Helper function
-- -------------------------------------------------------------
create or replace function advance_to_review_done(p_paper_id uuid)
returns table (id uuid, status text, round int, updated_at timestamptz)
language plpgsql
as $$
declare
  v_round int;
  v_pending int;
begin
  select p.round into v_round from papers p where p.id = p_paper_id;
  if v_round is null then return; end if;

  select count(*) into v_pending
    from paper_reviewers r
   where r.paper_id = p_paper_id
     and r.round = v_round
     and r.status in ('PENDING', 'RESCHEDULED');

  if v_pending > 0 then return; end if;

  return query
    update papers
       set status = 'REVIEW_DONE',
           updated_at = now()
     where papers.id = p_paper_id
       and papers.status = 'REVIEW_IN_PROGRESS'
    returning papers.id, papers.status, papers.round, papers.updated_at;
end;
$$;

-- -------------------------------------------------------------
-- Workload view
-- -------------------------------------------------------------
create or replace view active_reviewer_workload as
  select r.user_id,
         count(*)::int as active_count
    from paper_reviewers r
    join papers p on p.id = r.paper_id
   where r.status = 'PENDING'
     and r.round  = p.round
     and p.status in ('WAITING_FOR_REVIEW', 'REVIEW_IN_PROGRESS')
   group by r.user_id;

-- -------------------------------------------------------------
-- RLS (backend uses service-role key so these are permissive)
-- -------------------------------------------------------------
alter table paper_authors           enable row level security;
alter table paper_reviewers         enable row level security;
alter table paper_reviewer_requests enable row level security;
alter table paper_reviews_meta      enable row level security;
alter table review_ratings          enable row level security;
alter table paper_activity          enable row level security;

drop policy if exists "service_role_all" on paper_authors;
drop policy if exists "service_role_all" on paper_reviewers;
drop policy if exists "service_role_all" on paper_reviewer_requests;
drop policy if exists "service_role_all" on paper_reviews_meta;
drop policy if exists "service_role_all" on review_ratings;
drop policy if exists "service_role_all" on paper_activity;

create policy "service_role_all" on paper_authors           using (true) with check (true);
create policy "service_role_all" on paper_reviewers         using (true) with check (true);
create policy "service_role_all" on paper_reviewer_requests using (true) with check (true);
create policy "service_role_all" on paper_reviews_meta      using (true) with check (true);
create policy "service_role_all" on review_ratings          using (true) with check (true);
create policy "service_role_all" on paper_activity          using (true) with check (true);
