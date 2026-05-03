-- Cache AI suggestions on the paper itself (not in review meta)
alter table papers
  add column if not exists ai_suggestions jsonb;
