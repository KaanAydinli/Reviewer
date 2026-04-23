begin;

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  password_hash text not null,
  display_name text,
  created_at timestamptz default now()
);

create table if not exists admins (
  user_id uuid primary key references users(id) on delete cascade,
  created_at timestamptz default now()
);

do $$
begin
  if exists (
    select 1
    from users
    where id is not null
      and id::text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
  ) then
    raise exception 'users.id contains values that are not valid UUIDs';
  end if;

  if exists (
    select 1
    from notifications
    where user_id is not null
      and user_id::text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
  ) then
    raise exception 'notifications.user_id contains values that are not valid UUIDs';
  end if;

  if exists (
    select 1
    from scores
    where user_id is not null
      and user_id::text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
  ) then
    raise exception 'scores.user_id contains values that are not valid UUIDs';
  end if;

  if exists (
    select 1
    from scores
    where lab_id is not null
      and lab_id::text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
  ) then
    raise exception 'scores.lab_id contains values that are not valid UUIDs';
  end if;

  if exists (
    select 1
    from admins
    where user_id is not null
      and user_id::text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
  ) then
    raise exception 'admins.user_id contains values that are not valid UUIDs';
  end if;

  if exists (
    select 1
    from lab_management_labs
    where host_id is not null
      and host_id::text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
  ) then
    raise exception 'lab_management_labs.host_id contains values that are not valid UUIDs';
  end if;

  if exists (
    select 1
    from lab_management_memberships
    where user_id is not null
      and user_id::text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
  ) then
    raise exception 'lab_management_memberships.user_id contains values that are not valid UUIDs';
  end if;
end $$;

alter table if exists notifications
  alter column user_id type uuid using user_id::uuid;

alter table if exists scores
  alter column lab_id type uuid using lab_id::uuid,
  alter column user_id type uuid using user_id::uuid;

alter table if exists admins
  alter column user_id type uuid using user_id::uuid;

alter table if exists lab_management_labs
  alter column host_id type uuid using host_id::uuid;

alter table if exists lab_management_memberships
  alter column user_id type uuid using user_id::uuid;

alter table if exists notifications
  drop constraint if exists notifications_user_id_fkey,
  add constraint notifications_user_id_fkey
  foreign key (user_id) references users(id) on delete cascade;

alter table if exists scores
  drop constraint if exists scores_lab_id_fkey,
  drop constraint if exists scores_user_id_fkey,
  add constraint scores_lab_id_fkey
  foreign key (lab_id) references lab_management_labs(id) on delete cascade,
  add constraint scores_user_id_fkey
  foreign key (user_id) references users(id) on delete cascade;

alter table if exists admins
  drop constraint if exists admins_user_id_fkey,
  add constraint admins_user_id_fkey
  foreign key (user_id) references users(id) on delete cascade;

alter table if exists lab_management_labs
  drop constraint if exists lab_management_labs_host_id_fkey,
  add constraint lab_management_labs_host_id_fkey
  foreign key (host_id) references users(id) on delete cascade;

alter table if exists lab_management_memberships
  drop constraint if exists lab_management_memberships_user_id_fkey,
  add constraint lab_management_memberships_user_id_fkey
  foreign key (user_id) references users(id) on delete cascade;

commit;