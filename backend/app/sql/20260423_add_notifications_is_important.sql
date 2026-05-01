alter table if exists notifications
add column if not exists is_important boolean default false;
