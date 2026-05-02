-- Lab calendar custom events table
-- Required for the calendar feature to allow hosts and members to add custom events.

create extension if not exists "pgcrypto";

create table if not exists lab_calendar_events (
  id          uuid primary key default gen_random_uuid(),
  lab_id      uuid not null references lab_management_labs(id) on delete cascade,
  created_by  uuid not null references users(id) on delete cascade,
  title       text not null,
  date        date not null,
  type        text not null default 'custom',
  color       text not null default '#64748b',
  paper_id    uuid references papers(id) on delete set null,
  reviewer_id uuid references users(id) on delete set null,
  description text,
  range_start date,
  created_at  timestamptz not null default now()
);

create index if not exists lab_calendar_events_lab_idx on lab_calendar_events (lab_id);
create index if not exists lab_calendar_events_creator_idx on lab_calendar_events (created_by);
