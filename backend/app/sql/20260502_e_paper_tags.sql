create table if not exists paper_tags (
    id          bigserial primary key,
    name        varchar(100) not null,
    slug        varchar(100) not null unique,
    description text,
    is_system   boolean not null default false,
    created_at  timestamptz not null default now()
);

create table if not exists paper_tag_assignments (
    paper_id uuid   not null references papers(id) on delete cascade,
    tag_id   bigint not null references paper_tags(id) on delete cascade,
    primary key (paper_id, tag_id)
);

-- Seed default system tags
insert into paper_tags (name, slug, description, is_system) values
    ('Industry', 'industry', 'Papers targeting industry venues, conferences, or journals.', true),
    ('Research', 'research', 'Papers targeting academic research venues or journals.', true)
on conflict (slug) do nothing;
