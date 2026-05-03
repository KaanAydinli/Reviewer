"""Activity logger — thin wrapper over the repository.

Centralizing event_type strings here keeps the lab activity feed
consistent and lets us grep for all paper events from one file.
"""
from __future__ import annotations

from typing import Any

from app.db import paper_repository as repository


# Event type taxonomy — keep these stable, they show up in the UI feed
EVT_PAPER_CREATED = "paper.created"
EVT_PAPER_DELETED = "paper.deleted"
EVT_PAPER_ARCHIVED = "paper.archived"
EVT_PAPER_RESTARTED = "paper.restarted"
EVT_REVIEWERS_ASSIGNED = "reviewers.assigned"
EVT_AUTHORS_ADDED = "authors.added"
EVT_AUTHOR_REMOVED = "author.removed"
EVT_DEADLINE_UPDATED = "deadline.updated"
EVT_REVIEWER_COMPLETED = "reviewer.completed"
EVT_REVIEWER_DECLINED = "reviewer.declined"
EVT_REVIEWER_RESCHEDULED = "reviewer.rescheduled"
EVT_REVIEWER_REQUEST_RESOLVED = "reviewer.request_resolved"
EVT_RATINGS_SUBMITTED = "ratings.submitted"
EVT_CITATION_CHECK_DONE = "citation.checked"
EVT_AI_REVIEW_STARTED = "ai_review.started"
EVT_AI_REVIEW_DONE = "ai_review.done"
EVT_AI_REVIEW_FAILED = "ai_review.failed"
EVT_AI_REVIEW_SCORED = "ai_review.scored"
EVT_CHECKLIST_COMPLETED = "checklist.completed"
EVT_PAPER_READY = "paper.ready_to_submit"
EVT_STATUS_CHANGED = "paper.status_changed"


def log(
    *,
    paper_id: str,
    lab_id: str,
    actor_id: str | None,
    event_type: str,
    payload: dict[str, Any] | None = None,
) -> None:
    repository.insert_activity(
        paper_id=paper_id,
        lab_id=lab_id,
        actor_id=actor_id,
        event_type=event_type,
        payload=payload or {},
    )
