import uuid
from datetime import datetime, timedelta
from fastapi import HTTPException
from app.paper.paper_models import (
    ReviewerInfo, PaperOut, ReviewerStats, CreatePaperRequest,
    UpdatePaperStatusRequest, ReviewerRequestCreate, ReviewerRequestOut,
    AuthorSubmissionRequestOut, UserNotification, CalendarEvent,
    CreateCalendarEventRequest, ReviewerCompletionRequest, ReviewDoneChecklist,
)
from app.lab.lab_service import get_user_role
from app.notifications.service import create_notification_with_optional_email, get_user_notifications
from app.db import paper_repository

from app.paper.paper_store import _reviewers, _papers

def _reviewer_by_email(email: str | None) -> dict | None:
    if not email:
        return None
    lowered = email.lower()
    for reviewer in _reviewers.values():
        if reviewer.get("email", "").lower() == lowered:
            return reviewer
    return None

def _notify_users(user_ids: list[str], notification_type: str, message: str):
    """Best-effort fan-out notification; skips invalid/empty user ids."""
    import sys
    for user_id in user_ids:
        if not user_id:
            continue
        try:
            create_notification_with_optional_email(
                user_id,
                notification_type,
                message,
                send_mail=True,
            )
        except Exception as e:
            print(f"[_notify_users] Error notifying {user_id}: {e!r}", file=sys.stderr, flush=True)
            continue

def _actor_roles_for_paper(paper: dict, actor_user_id: str, actor_email: str | None) -> set[str]:
    roles: set[str] = set()
    try:
        if get_user_role(actor_user_id) == "host":
            roles.add("host")
    except HTTPException:
        pass

    if actor_user_id in paper.get("author_ids", []):
        roles.add("author")

    reviewer = _reviewer_by_email(actor_email)
    if reviewer:
        reviewer_id = reviewer["id"]
        reviewer_name = reviewer["name"]
        if reviewer_id in paper.get("author_ids", []):
            roles.add("author")
        if not paper.get("author_ids") and reviewer_name in paper.get("authors", []):
            roles.add("author")
        if reviewer_id in paper.get("reviewer_ids", []):
            roles.add("reviewer")

    return roles

def _require_paper_role(
    paper: dict,
    actor_user_id: str,
    actor_email: str | None,
    allowed_roles: set[str],
):
    roles = _actor_roles_for_paper(paper, actor_user_id, actor_email)
    if roles.intersection(allowed_roles):
        return
    raise HTTPException(
        status_code=403,
        detail=(
            f"Only {', '.join(sorted(allowed_roles))} can perform this action. "
            f"Detected roles: {', '.join(sorted(roles)) if roles else 'none'}."
        ),
    )

def _normalize_status(status: str | None) -> str:
    mapping = {
        # Legacy → new canonical names
        "waiting_review": "reviewer_assignment",
        "waiting": "reviewer_assignment",
        "waiting_response": "venue_decision",
        "reviewing": "in_review",
        "submitted": "venue_decision",
        # Seed data aliases
        "paper_submitted": "review_done",
        "published": "review_done",
    }
    if not status:
        return "reviewer_assignment"
    return mapping.get(status, status)


def _review_done_checklist(paper: dict) -> ReviewDoneChecklist:
    completions = paper.get("reviewer_completions", {})
    reviewer_ids = paper.get("reviewer_ids", [])
    reviewer_review_done = len(reviewer_ids) > 0 and all(completions.get(rid, False) for rid in reviewer_ids)
    return ReviewDoneChecklist(
        ai_review_done=bool(paper.get("ai_review_done", False)),
        reference_check_done=bool(paper.get("reference_check_done", False)),
        format_check_done=bool(paper.get("format_check_done", False)),
        reviewer_review_done=reviewer_review_done,
    )


def _refresh_status_from_checklist(paper: dict):
    checklist = _review_done_checklist(paper)
    done = (
        checklist.ai_review_done
        and checklist.reference_check_done
        and checklist.format_check_done
        and checklist.reviewer_review_done
    )
    paper["status"] = "review_done" if done else "in_review"
