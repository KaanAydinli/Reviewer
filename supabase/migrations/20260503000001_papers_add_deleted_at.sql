-- Adds soft-delete (archive) columns to the papers table.
-- Idempotent: safe to re-run, and a no-op on databases where these
-- columns were added manually via the Supabase SQL editor.

alter table if exists papers
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid references users(id) on delete set null;

create index if not exists idx_papers_deleted_at on papers (deleted_at);
create index if not exists idx_papers_lab_active on papers (lab_id) where deleted_at is null;
