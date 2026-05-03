-- Adds the RATE_REVIEWERS state to paper_status.
--
-- The flow now is:
--   REVIEW_IN_PROGRESS → RATE_REVIEWERS → AI_REVIEW → AI_CHECKLIST → REVIEW_DONE → READY_TO_SUBMIT
--
-- Authors must rate each completed reviewer while the paper sits in
-- RATE_REVIEWERS. Once every author has rated every completed reviewer,
-- the backend transitions the paper to AI_REVIEW and kicks off AI review.
-- Previously the rating UI was only reachable from REVIEW_DONE, which the
-- checklist completion path skipped over in the same transaction, so
-- ratings could never actually be submitted.

alter type paper_status add value if not exists 'RATE_REVIEWERS' after 'REVIEW_IN_PROGRESS';
