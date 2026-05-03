alter table papers
  add column if not exists paper_parse_cache jsonb;
