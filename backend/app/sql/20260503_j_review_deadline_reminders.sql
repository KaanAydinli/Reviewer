create table if not exists review_deadline_reminders (
  id uuid primary key default gen_random_uuid(),
  reviewer_id uuid not null references paper_reviewers(id) on delete cascade,
  paper_id uuid not null references papers(id) on delete cascade,
  reminder_kind text not null check (
    reminder_kind in ('five_day', 'one_day', 'due_today', 'overdue')
  ),
  deadline date not null,
  scheduled_for timestamptz not null,
  sent_at timestamptz not null default now()
);

create unique index if not exists idx_review_deadline_reminders_unique
on review_deadline_reminders (reviewer_id, reminder_kind, deadline);

create index if not exists idx_review_deadline_reminders_paper_id
on review_deadline_reminders (paper_id);
