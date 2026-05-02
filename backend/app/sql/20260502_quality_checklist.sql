-- =============================================================
-- Empirical Standards quality checklist
-- Stores the SIGSOFT empirical standards questions once and
-- per-paper quality checklist answers (filled by AI, editable
-- by authors).
-- =============================================================

create extension if not exists "pgcrypto";

drop table if exists paper_quality_checklist_answers cascade;
drop table if exists paper_quality_checklists cascade;
drop table if exists empirical_standard_questions cascade;
drop table if exists empirical_standards cascade;

-- -------------------------------------------------------------
-- empirical_standards (one row per SIGSOFT standard)
-- -------------------------------------------------------------
create table empirical_standards (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique,
  name         text not null,
  description  text not null default '',
  source_url   text,
  created_at   timestamptz not null default now()
);

-- -------------------------------------------------------------
-- empirical_standard_questions
-- -------------------------------------------------------------
create table empirical_standard_questions (
  id            uuid primary key default gen_random_uuid(),
  standard_id   uuid not null references empirical_standards(id) on delete cascade,
  category      text not null,           -- 'Essential' | 'Desirable' | 'Extraordinary'
  prompt        text not null,
  order_index   int  not null default 0,
  created_at    timestamptz not null default now(),
  unique (standard_id, prompt)
);
create index esq_standard_idx on empirical_standard_questions (standard_id, order_index);

-- -------------------------------------------------------------
-- paper_quality_checklists (one row per paper)
-- -------------------------------------------------------------
create table paper_quality_checklists (
  paper_id       uuid primary key references papers(id) on delete cascade,
  standard_ids   uuid[] not null default '{}',
  ai_filled_at   timestamptz,
  ai_error       text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- -------------------------------------------------------------
-- paper_quality_checklist_answers (one row per question per paper)
-- -------------------------------------------------------------
create table paper_quality_checklist_answers (
  id                uuid primary key default gen_random_uuid(),
  paper_id          uuid not null references papers(id) on delete cascade,
  question_id       uuid not null references empirical_standard_questions(id) on delete cascade,
  answer            boolean not null default false,
  edited_by_author  boolean not null default false,
  updated_at        timestamptz not null default now(),
  unique (paper_id, question_id)
);
create index pqca_paper_idx on paper_quality_checklist_answers (paper_id);

alter table empirical_standards               enable row level security;
alter table empirical_standard_questions      enable row level security;
alter table paper_quality_checklists          enable row level security;
alter table paper_quality_checklist_answers   enable row level security;
