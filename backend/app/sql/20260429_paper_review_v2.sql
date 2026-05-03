-- =============================================================
-- Paper Review v2 — hard reset
-- Drops the legacy paper service tables and rebuilds the schema
-- according to the new state-driven workflow.
-- =============================================================

-- Required extensions
create extension if not exists "pgcrypto";

-- -------------------------------------------------------------
-- Drop legacy tables (cascade clears dependent constraints)
-- -------------------------------------------------------------
drop table if exists paper_service_paper_records cascade;
drop table if exists paper_service_paper_authors cascade;
drop table if exists paper_service_paper_reviewers cascade;
drop table if exists paper_service_paper_reviewer_requests cascade;
drop table if exists paper_service_paper_author_submission_requests cascade;
drop table if exists paper_service_paper_past_rounds cascade;
drop table if exists paper_service_calendar_event_records cascade;
drop table if exists paper_service_papers cascade;
drop table if exists paper_service_calendar_events cascade;

-- Drop new tables too so the migration can be re-run cleanly during dev
drop table if exists review_ratings cascade;
drop table if exists paper_activity cascade;
drop table if exists paper_reviews_meta cascade;
drop table if exists paper_reviewer_requests cascade;
drop table if exists paper_reviewers cascade;
drop table if exists paper_authors cascade;
drop table if exists papers cascade;

drop type if exists paper_status cascade;
drop type if exists reviewer_status cascade;
drop type if exists reviewer_request_type cascade;
drop type if exists reviewer_request_status cascade;

-- -------------------------------------------------------------
-- Enums
-- -------------------------------------------------------------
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

create type reviewer_status as enum (
  'PENDING',
  'COMPLETED',
  'DECLINED',
  'RESCHEDULED'
);

create type reviewer_request_type as enum (
  'DECLINE',
  'RESCHEDULE'
);

create type reviewer_request_status as enum (
  'PENDING',
  'APPROVED',
  'REJECTED'
);

-- -------------------------------------------------------------
-- papers
-- -------------------------------------------------------------
create table papers (
  id            uuid primary key default gen_random_uuid(),
  lab_id        uuid not null references lab_management_labs(id) on delete cascade,
  overleaf_url  text not null,
  title         text not null default '',
  status        paper_status not null default 'WAITING_FOR_REVIEW',
  round         int  not null default 1,
  created_by    uuid not null references users(id) on delete restrict,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create unique index papers_overleaf_url_key on papers (overleaf_url);
create index papers_lab_id_idx on papers (lab_id);
create index papers_status_idx on papers (status);

-- -------------------------------------------------------------
-- paper_authors (matched scraped authors → users)
-- -------------------------------------------------------------
create table paper_authors (
  id        uuid primary key default gen_random_uuid(),
  paper_id  uuid not null references papers(id) on delete cascade,
  user_id   uuid not null references users(id) on delete cascade,
  unique (paper_id, user_id)
);
create index paper_authors_paper_idx on paper_authors (paper_id);
create index paper_authors_user_idx on paper_authors (user_id);

-- -------------------------------------------------------------
-- paper_reviewers
-- -------------------------------------------------------------
create table paper_reviewers (
  id            uuid primary key default gen_random_uuid(),
  paper_id      uuid not null references papers(id) on delete cascade,
  user_id       uuid not null references users(id) on delete cascade,
  status        reviewer_status not null default 'PENDING',
  deadline      date,
  assigned_at   timestamptz not null default now(),
  completed_at  timestamptz,
  reason_text   text,
  round         int not null default 1,
  unique (paper_id, user_id, round)
);
create index paper_reviewers_paper_idx on paper_reviewers (paper_id);
create index paper_reviewers_user_idx on paper_reviewers (user_id);
create index paper_reviewers_status_idx on paper_reviewers (status);

-- -------------------------------------------------------------
-- paper_reviewer_requests (decline / reschedule)
-- -------------------------------------------------------------
create table paper_reviewer_requests (
  id              uuid primary key default gen_random_uuid(),
  reviewer_id     uuid not null references paper_reviewers(id) on delete cascade,
  type            reviewer_request_type not null,
  reason          text not null,
  requested_date  date,
  status          reviewer_request_status not null default 'PENDING',
  created_at      timestamptz not null default now(),
  resolved_at     timestamptz
);
create index paper_reviewer_requests_reviewer_idx on paper_reviewer_requests (reviewer_id);
create index paper_reviewer_requests_status_idx on paper_reviewer_requests (status);

-- -------------------------------------------------------------
-- paper_reviews_meta (one row per paper)
-- -------------------------------------------------------------
create table paper_reviews_meta (
  paper_id              uuid primary key references papers(id) on delete cascade,
  global_deadline       date,
  venue                 text,
  citation_checked      boolean not null default false,
  ai_review_started_at  timestamptz,
  ai_review_done_at     timestamptz,
  ai_review_error       text,
  checklist_state       jsonb not null default '{}'::jsonb,
  updated_at            timestamptz not null default now()
);

-- -------------------------------------------------------------
-- review_ratings (authors rate reviewers)
-- -------------------------------------------------------------
create table review_ratings (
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
create index review_ratings_paper_idx on review_ratings (paper_id);
create index review_ratings_reviewer_idx on review_ratings (reviewer_id);

-- -------------------------------------------------------------
-- paper_activity (per-paper + lab-wide event log)
-- -------------------------------------------------------------
create table paper_activity (
  id          uuid primary key default gen_random_uuid(),
  paper_id    uuid not null references papers(id) on delete cascade,
  lab_id      uuid not null references lab_management_labs(id) on delete cascade,
  actor_id    uuid references users(id) on delete set null,
  event_type  text not null,
  payload     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index paper_activity_paper_idx on paper_activity (paper_id);
create index paper_activity_lab_idx on paper_activity (lab_id, created_at desc);

-- -------------------------------------------------------------
-- Atomic transition: REVIEW_IN_PROGRESS → REVIEW_DONE
--   Only succeeds if the paper is currently REVIEW_IN_PROGRESS
--   AND every reviewer for the current round has status COMPLETED
--   or DECLINED (i.e. zero PENDING/RESCHEDULED).
-- Returns 1 row (the paper) on success, 0 rows otherwise.
-- -------------------------------------------------------------
create or replace function advance_to_review_done(p_paper_id uuid)
returns table (id uuid, status paper_status, round int, updated_at timestamptz)
language plpgsql
as $$
declare
  v_round int;
  v_pending int;
begin
  select p.round into v_round from papers p where p.id = p_paper_id;
  if v_round is null then
    return;
  end if;

  select count(*) into v_pending
    from paper_reviewers r
   where r.paper_id = p_paper_id
     and r.round = v_round
     and r.status in ('PENDING', 'RESCHEDULED');

  if v_pending > 0 then
    return;
  end if;

  return query
    update papers
       set status = 'REVIEW_DONE'::paper_status,
           updated_at = now()
     where papers.id = p_paper_id
       and papers.status = 'REVIEW_IN_PROGRESS'::paper_status
    returning papers.id, papers.status, papers.round, papers.updated_at;
end;
$$;

-- -------------------------------------------------------------
-- Helper view: workload per user (active reviewer assignments)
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

-- =============================================================
-- RLS (defined for completeness; backend uses service-role key)
-- =============================================================
alter table papers                  enable row level security;
alter table paper_authors           enable row level security;
alter table paper_reviewers         enable row level security;
alter table paper_reviewer_requests enable row level security;
alter table paper_reviews_meta      enable row level security;
alter table review_ratings          enable row level security;
alter table paper_activity          enable row level security;

drop policy if exists "papers_lab_member_select" on papers;
create policy "papers_lab_member_select" on papers
  for select using (
    exists (
      select 1 from lab_management_labs l
       where l.id = papers.lab_id and l.host_id = auth.uid()
    )
    or exists (
      select 1 from lab_management_memberships m
       where m.lab_id = papers.lab_id and m.user_id = auth.uid()
    )
  );

drop policy if exists "paper_authors_lab_member_select" on paper_authors;
create policy "paper_authors_lab_member_select" on paper_authors
  for select using (
    exists (
      select 1 from papers p
       where p.id = paper_authors.paper_id
         and (
           exists (select 1 from lab_management_labs l
                    where l.id = p.lab_id and l.host_id = auth.uid())
           or exists (select 1 from lab_management_memberships m
                       where m.lab_id = p.lab_id and m.user_id = auth.uid())
         )
    )
  );

drop policy if exists "paper_reviewers_lab_member_select" on paper_reviewers;
create policy "paper_reviewers_lab_member_select" on paper_reviewers
  for select using (
    exists (
      select 1 from papers p
       where p.id = paper_reviewers.paper_id
         and (
           exists (select 1 from lab_management_labs l
                    where l.id = p.lab_id and l.host_id = auth.uid())
           or exists (select 1 from lab_management_memberships m
                       where m.lab_id = p.lab_id and m.user_id = auth.uid())
         )
    )
  );

drop policy if exists "paper_activity_lab_member_select" on paper_activity;
create policy "paper_activity_lab_member_select" on paper_activity
  for select using (
    exists (
      select 1 from lab_management_labs l
       where l.id = paper_activity.lab_id and l.host_id = auth.uid()
    )
    or exists (
      select 1 from lab_management_memberships m
       where m.lab_id = paper_activity.lab_id and m.user_id = auth.uid()
    )
  );
