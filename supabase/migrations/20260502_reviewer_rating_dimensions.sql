-- Add three-dimensional rating system to review_ratings
-- Quality of comments, Quantity of feedbacks, Timeliness (each 1-5 scale)

alter table review_ratings
  add column quality_score int check (quality_score is null or quality_score between 1 and 5),
  add column quantity_score int check (quantity_score is null or quantity_score between 1 and 5),
  add column timeliness_score int check (timeliness_score is null or timeliness_score between 1 and 5);

-- Deprecate old `rating` column by making it nullable (for backward compat during rollout)
alter table review_ratings
  alter column rating drop not null;

-- Update unique constraint to reflect new dimensions
-- The old unique constraint is still needed for compatibility
-- New ratings will use the three columns

create index review_ratings_reviewer_idx_updated on review_ratings (reviewer_id, round);
create index review_ratings_quality_idx on review_ratings (quality_score);
create index review_ratings_quantity_idx on review_ratings (quantity_score);
create index review_ratings_timeliness_idx on review_ratings (timeliness_score);
