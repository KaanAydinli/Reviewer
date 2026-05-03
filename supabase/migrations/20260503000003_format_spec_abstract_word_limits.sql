alter table public.format_specs
  add column if not exists min_abstract_words integer,
  add column if not exists max_abstract_words integer;
