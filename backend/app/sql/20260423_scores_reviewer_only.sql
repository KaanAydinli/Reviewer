alter table if exists scores
  drop constraint if exists scores_role_check;

update scores
set role = 'reviewer'
where role <> 'reviewer';

alter table if exists scores
  add constraint scores_role_check check (role in ('reviewer'));
