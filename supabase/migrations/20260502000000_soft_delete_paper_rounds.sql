-- Preserve deleted paper history so re-uploaded papers can continue round numbers.

alter table papers
add column if not exists deleted_at timestamptz null,
add column if not exists deleted_by uuid null references users(id) on delete set null;

with keepers as (
  select distinct on (lab_id, overleaf_url)
    id
  from papers
  where deleted_at is null
  order by lab_id, overleaf_url, created_at desc, id desc
),
duplicates as (
  select p.id
  from papers p
  where p.deleted_at is null
    and exists (
      select 1
      from papers p2
      where p2.deleted_at is null
        and p2.lab_id = p.lab_id
        and p2.overleaf_url = p.overleaf_url
        and p2.id <> p.id
    )
    and p.id not in (select id from keepers)
)
update papers p
set
  deleted_at = now(),
  updated_at = now()
from duplicates d
where p.id = d.id;

drop index if exists papers_overleaf_url_key;

create unique index if not exists papers_active_overleaf_url_key
on papers (lab_id, overleaf_url)
where deleted_at is null;

create index if not exists papers_deleted_at_idx
on papers (deleted_at);
