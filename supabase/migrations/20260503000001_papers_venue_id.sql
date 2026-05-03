alter table papers
  add column if not exists venue_id bigint references venues(id);
