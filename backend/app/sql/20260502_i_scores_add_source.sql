alter table if exists scores
  add column if not exists source text not null default 'human'
  check (source in ('human', 'ai'));

create index if not exists idx_scores_source on scores (source);
