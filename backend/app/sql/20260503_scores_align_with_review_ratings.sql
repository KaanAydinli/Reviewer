alter table if exists scores
  add column if not exists paper_id uuid references papers(id) on delete cascade,
  add column if not exists reviewer_id uuid references paper_reviewers(id) on delete cascade,
  add column if not exists rater_id uuid references users(id) on delete cascade,
  add column if not exists rating integer,
  add column if not exists round integer,
  add column if not exists quality_score integer,
  add column if not exists quantity_score integer,
  add column if not exists timeliness_score integer,
  add column if not exists source text not null default 'human';

alter table if exists scores
  drop constraint if exists scores_role_check;

alter table if exists scores
  add constraint scores_role_check
  check (role = 'reviewer');

alter table if exists scores
  drop constraint if exists scores_source_check;

alter table if exists scores
  add constraint scores_source_check
  check (source = any (array['human'::text, 'ai'::text]));

alter table if exists scores
  drop constraint if exists scores_rating_check;

alter table if exists scores
  add constraint scores_rating_check
  check (rating is null or (rating >= 1 and rating <= 5));

alter table if exists scores
  drop constraint if exists scores_quality_score_check;

alter table if exists scores
  add constraint scores_quality_score_check
  check (quality_score is null or (quality_score >= 1 and quality_score <= 5));

alter table if exists scores
  drop constraint if exists scores_quantity_score_check;

alter table if exists scores
  add constraint scores_quantity_score_check
  check (quantity_score is null or (quantity_score >= 1 and quantity_score <= 5));

alter table if exists scores
  drop constraint if exists scores_timeliness_score_check;

alter table if exists scores
  add constraint scores_timeliness_score_check
  check (timeliness_score is null or (timeliness_score >= 1 and timeliness_score <= 5));

update scores s
set user_id = pr.user_id
from paper_reviewers pr
where s.reviewer_id = pr.id
  and s.user_id <> pr.user_id;

insert into scores (
  lab_id,
  user_id,
  role,
  points,
  reason,
  created_at,
  source,
  paper_id,
  reviewer_id,
  rater_id,
  rating,
  round,
  quality_score,
  quantity_score,
  timeliness_score
)
select
  p.lab_id,
  pr.user_id,
  'reviewer',
  coalesce(
    rr.rating,
    round(((coalesce(rr.quality_score, 0) + coalesce(rr.quantity_score, 0) + coalesce(rr.timeliness_score, 0)) / 3.0))::int
  ),
  coalesce(nullif(rr.reason_text, ''), 'Review rating'),
  rr.created_at,
  'human',
  rr.paper_id,
  rr.reviewer_id,
  rr.rater_id,
  rr.rating,
  rr.round,
  rr.quality_score,
  rr.quantity_score,
  rr.timeliness_score
from review_ratings rr
join papers p on p.id = rr.paper_id
join paper_reviewers pr on pr.id = rr.reviewer_id
where not exists (
  select 1
  from scores s
  where s.reviewer_id = rr.reviewer_id
    and s.rater_id = rr.rater_id
    and coalesce(s.round, -1) = coalesce(rr.round, -1)
    and s.source = 'human'
);

create index if not exists idx_scores_paper_id
  on scores (paper_id);

create index if not exists idx_scores_reviewer_id
  on scores (reviewer_id);

create index if not exists idx_scores_rater_id
  on scores (rater_id);

create index if not exists idx_scores_round
  on scores (round);

create unique index if not exists idx_scores_reviewer_rater_round_source
  on scores (reviewer_id, rater_id, round, source);
