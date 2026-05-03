"""Enum constants for the Paper Review v2 workflow.

These mirror the Postgres enum types defined in
`backend/app/sql/20260429_paper_review_v2.sql` and the canonical
spec in `Deliverables/`. String values are uppercase to match the
DB columns directly — there are NO legacy lowercase aliases.
"""
from enum import Enum


class PaperStatus(str, Enum):
    WAITING_FOR_REVIEW = "WAITING_FOR_REVIEW"
    REVIEW_IN_PROGRESS = "REVIEW_IN_PROGRESS"
    RATE_REVIEWERS = "RATE_REVIEWERS"
    REVIEW_DONE = "REVIEW_DONE"
    CITATION_CHECK = "CITATION_CHECK"
    AI_REVIEW = "AI_REVIEW"
    AI_CHECKLIST = "AI_CHECKLIST"
    READY_TO_SUBMIT = "READY_TO_SUBMIT"


class ReviewerStatus(str, Enum):
    PENDING = "PENDING"
    COMPLETED = "COMPLETED"
    DECLINED = "DECLINED"
    RESCHEDULED = "RESCHEDULED"


class ReviewerRequestType(str, Enum):
    DECLINE = "DECLINE"
    RESCHEDULE = "RESCHEDULE"


class ReviewerRequestStatus(str, Enum):
    PENDING = "PENDING"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"


class ActorRole(str, Enum):
    HOST = "HOST"
    AUTHOR = "AUTHOR"
    REVIEWER = "REVIEWER"
    MEMBER = "MEMBER"
