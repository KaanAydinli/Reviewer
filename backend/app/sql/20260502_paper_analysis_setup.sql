-- =============================================================
-- Paper Analysis Setup
--
-- Design:
--   papers           = single source of truth for a paper
--                      (gets overleaf_invite_url, main_tex_path, venue_id)
--   analysis_runs    = violations report tied to a review paper
--                      paper_id → papers
--   conversion_jobs  = conversion; source → papers, output → analysis_papers
--   analysis_papers  = slim output container for converted papers
-- =============================================================

create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------
-- templates: add missing columns, fix created_by
-- -----------------------------------------------------------------
alter table templates
  add column if not exists invite_url                     text,
  add column if not exists main_file                      text,
  add column if not exists spec_override                  jsonb,
  add column if not exists detected_bib_style             varchar(100),
  add column if not exists detected_bib_style_confidence  float,
  add column if not exists accepted_bib_styles            text[],
  add column if not exists unresolvable                   text[],
  add column if not exists status                         varchar(20) not null default 'pending';

alter table templates drop constraint if exists templates_created_by_fkey;
do $$
declare col_type text;
begin
  select data_type into col_type
    from information_schema.columns
   where table_schema = 'public' and table_name = 'templates' and column_name = 'created_by';
  if col_type <> 'character varying' then
    alter table templates alter column created_by type varchar(50) using null;
  end if;
end $$;

-- -----------------------------------------------------------------
-- format_specs: add lab_id
-- -----------------------------------------------------------------
alter table format_specs
  add column if not exists lab_id uuid references lab_management_labs(id) on delete set null;

-- -----------------------------------------------------------------
-- reference_specs: add lab_id
-- -----------------------------------------------------------------
alter table reference_specs
  add column if not exists lab_id uuid references lab_management_labs(id) on delete set null;

-- -----------------------------------------------------------------
-- venues: add lab_id, fix created_by
-- -----------------------------------------------------------------
alter table venues
  add column if not exists lab_id uuid references lab_management_labs(id) on delete set null;

alter table venues drop constraint if exists venues_created_by_fkey;
do $$
declare col_type text;
begin
  select data_type into col_type
    from information_schema.columns
   where table_schema = 'public' and table_name = 'venues' and column_name = 'created_by';
  if col_type <> 'character varying' then
    alter table venues alter column created_by type varchar(50) using null;
  end if;
end $$;

-- -----------------------------------------------------------------
-- main_papers: fix lab_id bigint → uuid FK to lab_management_labs
-- -----------------------------------------------------------------
do $$
declare col_type text;
begin
  select data_type into col_type
    from information_schema.columns
   where table_schema = 'public' and table_name = 'main_papers' and column_name = 'lab_id';
  if col_type = 'bigint' then
    alter table main_papers drop constraint if exists main_papers_lab_id_fkey;
    alter table main_papers alter column lab_id type uuid using null;
    alter table main_papers
      add constraint main_papers_lab_id_fkey
        foreign key (lab_id) references lab_management_labs(id) on delete cascade;
  end if;
end $$;

-- -----------------------------------------------------------------
-- papers: add analysis fields + change status to text
-- -----------------------------------------------------------------
alter table papers
  add column if not exists overleaf_invite_url text not null default '',
  add column if not exists main_tex_path       text,
  add column if not exists venue_id            bigint references venues(id) on delete set null;


-- -----------------------------------------------------------------
-- analysis_papers — slim output container for converted papers
-- -----------------------------------------------------------------
create table if not exists analysis_papers (
  id           uuid        primary key default gen_random_uuid(),
  lab_id       uuid        not null references lab_management_labs(id) on delete cascade,
  venue_id     bigint      references venues(id) on delete set null,
  title        varchar(255),
  overleaf_url text,
  status       varchar(50) not null default 'pending',
  created_at   timestamptz not null default now()
);

create index if not exists analysis_papers_lab_id_idx on analysis_papers (lab_id);

-- -----------------------------------------------------------------
-- analysis_runs: fix paper_id → papers, add stage
-- -----------------------------------------------------------------
do $$
declare col_type text;
begin
  select data_type into col_type
    from information_schema.columns
   where table_schema = 'public' and table_name = 'analysis_runs' and column_name = 'paper_id';
  if col_type = 'bigint' then
    alter table analysis_runs drop constraint if exists analysis_runs_paper_id_fkey;
    truncate table analysis_runs;
    alter table analysis_runs alter column paper_id type uuid using null;
  end if;
end $$;

-- ensure FK points to papers (drop and re-add to be safe)
alter table analysis_runs drop constraint if exists analysis_runs_paper_id_fkey;
alter table analysis_runs
  add constraint analysis_runs_paper_id_fkey
    foreign key (paper_id) references papers(id) on delete cascade;

alter table analysis_runs
  add column if not exists stage varchar(100);

-- -----------------------------------------------------------------
-- conversion_jobs: paper_id → papers, output_paper_id → analysis_papers
--                  add output_main_tex_path, output_bundle_path
-- -----------------------------------------------------------------
do $$
declare col_type text;
begin
  select data_type into col_type
    from information_schema.columns
   where table_schema = 'public' and table_name = 'conversion_jobs' and column_name = 'paper_id';
  if col_type = 'bigint' then
    alter table conversion_jobs
      drop constraint if exists conversion_jobs_paper_id_fkey,
      drop constraint if exists conversion_jobs_output_paper_id_fkey;
    truncate table conversion_jobs;
    alter table conversion_jobs
      alter column paper_id        type uuid using null,
      alter column output_paper_id type uuid using null;
  end if;
end $$;

alter table conversion_jobs drop constraint if exists conversion_jobs_paper_id_fkey;
alter table conversion_jobs drop constraint if exists conversion_jobs_output_paper_id_fkey;
alter table conversion_jobs
  add constraint conversion_jobs_paper_id_fkey
    foreign key (paper_id) references papers(id) on delete cascade,
  add constraint conversion_jobs_output_paper_id_fkey
    foreign key (output_paper_id) references analysis_papers(id) on delete set null;

alter table conversion_jobs
  add column if not exists output_main_tex_path text,
  add column if not exists output_bundle_path   text;

-- -----------------------------------------------------------------
-- user_notifications: fix paper_id → papers
-- -----------------------------------------------------------------
do $$
declare col_type text;
begin
  select data_type into col_type
    from information_schema.columns
   where table_schema = 'public' and table_name = 'user_notifications' and column_name = 'paper_id';
  if col_type = 'bigint' then
    alter table user_notifications drop constraint if exists user_notifications_paper_id_fkey;
    alter table user_notifications alter column paper_id type uuid using null;
  end if;
end $$;

alter table user_notifications drop constraint if exists user_notifications_paper_id_fkey;
alter table user_notifications
  add constraint user_notifications_paper_id_fkey
    foreign key (paper_id) references papers(id) on delete set null;
