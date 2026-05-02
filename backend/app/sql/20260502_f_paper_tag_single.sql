-- Replace many-to-many tag assignments with a single tag_id on papers
drop table if exists paper_tag_assignments;

alter table papers
    add column if not exists tag_id bigint references paper_tags(id) on delete set null;
