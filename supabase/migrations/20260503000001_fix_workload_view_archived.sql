-- Fix: archived papers should not count towards active reviewer workload.
-- Previously deleted_at was not checked, so PENDING reviewers on archived
-- papers still appeared "busy" in the assign-reviewer panel.

create or replace view active_reviewer_workload as
  select r.user_id,
         count(*)::int as active_count
    from paper_reviewers r
    join papers p on p.id = r.paper_id
   where r.status = 'PENDING'
     and r.round  = p.round
     and p.status in ('WAITING_FOR_REVIEW', 'REVIEW_IN_PROGRESS')
     and p.deleted_at is null
   group by r.user_id;
