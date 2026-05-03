-- Paper properties that belong on the paper, not in review meta
alter table papers
  add column if not exists tag          text,
  add column if not exists paper_type   text,
  add column if not exists ai_suggestions jsonb;
