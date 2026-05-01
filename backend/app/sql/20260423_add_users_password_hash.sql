alter table if exists users
  add column if not exists password_hash text;

update users
set password_hash = ''
where password_hash is null;

alter table if exists users
  alter column password_hash set not null;
