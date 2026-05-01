import uuid
from datetime import datetime, timedelta
from fastapi import HTTPException
from app.paper.paper_models import (
    ReviewerInfo, PaperOut, ReviewerStats, CreatePaperRequest,
    UpdatePaperStatusRequest, ReviewerRequestCreate, ReviewerRequestOut,
    AuthorSubmissionRequestOut, UserNotification, CalendarEvent,
    CreateCalendarEventRequest, ReviewerCompletionRequest, ReviewDoneChecklist,
    RoundOutcomeRequest, STAGE_ORDER,
)
from app.lab.lab_service import get_user_role
from app.notifications.service import create_notification, get_user_notifications
from app.db import paper_repository

from app.paper.paper_store import _papers, _persist_state_to_repository, _persist_paper, _today_str, _display_name_for_user_id
from app.paper.paper_calendar_service import (
    upsert_paper_deadline_range,
    remove_all_review_deadlines_for_paper,
    remove_response_deadline,
)
from app.paper.paper_utils import _require_paper_role, _normalize_status, _review_done_checklist, _refresh_status_from_checklist, _notify_users
from app.paper.paper_core_service import _build_paper_out

# Stages where moving backward is blocked
_LOCKED_FROM = STAGE_ORDER.index("in_review")


def update_paper_status(
    paper_id: str,
    req: UpdatePaperStatusRequest,
    actor_user_id: str,
    actor_email: str | None,
) -> PaperOut:
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")

    normalized = _normalize_status(req.status)
    valid_statuses = set(STAGE_ORDER)
    if normalized not in valid_statuses:
        raise HTTPException(status_code=400, detail=f"Invalid status: {req.status}")

    paper = _papers[paper_id]
    _require_paper_role(paper, actor_user_id, actor_email, {"host", "author"})

    prev_status = _normalize_status(paper.get("status"))

    # Cannot start in_review without at least 1 reviewer
    if normalized == "in_review" and len(paper.get("reviewer_ids", [])) == 0:
        raise HTTPException(
            status_code=400,
            detail="Cannot transition to 'In Review'. Please assign at least 1 reviewer first."
        )

    if normalized == "venue_decision":
        reviewer_ids = paper.get("reviewer_ids", [])
        if len(reviewer_ids) == 0:
            raise HTTPException(
                status_code=400,
                detail="Cannot move to 'Venue Decision' without reviewers.",
            )

        requests = paper.get("requests", {})
        accepted = 0
        approved = 0
        for rid in reviewer_ids:
            req_entry = requests.get(rid)
            if not req_entry:
                raise HTTPException(
                    status_code=400,
                    detail="All reviewers must respond before moving to Venue Decision.",
                )
            if req_entry.get("status") == "pending":
                raise HTTPException(
                    status_code=400,
                    detail="All reviewers must respond before moving to Venue Decision.",
                )
            if req_entry.get("type") == "assignment" and req_entry.get("status") in {"accepted", "approved"}:
                accepted += 1
            if req_entry.get("type") == "assignment" and req_entry.get("status") == "approved":
                approved += 1

        if accepted == 0:
            raise HTTPException(
                status_code=400,
                detail="At least one reviewer must accept before moving to Venue Decision.",
            )
        if approved < accepted:
            raise HTTPException(
                status_code=400,
                detail="Host must approve accepted reviewers before moving to Venue Decision.",
            )


    # Prevent backward transitions once in_review or beyond
    prev_idx = STAGE_ORDER.index(prev_status) if prev_status in STAGE_ORDER else 0
    target_idx = STAGE_ORDER.index(normalized) if normalized in STAGE_ORDER else 0
    if target_idx < prev_idx and prev_idx >= _LOCKED_FROM:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot move paper back to '{normalized}' from '{prev_status}'."
        )

    paper["status"] = normalized

    # Entering in_review: record start date and update paper deadline range
    if normalized == "in_review" and prev_status != "in_review":
        paper["review_started_at"] = _today_str()
        upsert_paper_deadline_range(paper_id)

    # Moving back to reviewer_assignment mid-flow: treat as new round
    if normalized == "reviewer_assignment" and prev_status not in ("reviewer_assignment",):
        _archive_reviewers_and_start_round(paper, paper_id)

    # Validate review_done prerequisites
    if normalized == "review_done":
        checklist = _review_done_checklist(paper)
        if not (checklist.ai_review_done and checklist.reference_check_done
                and checklist.format_check_done and checklist.reviewer_review_done):
            raise HTTPException(
                status_code=400,
                detail="Cannot set review_done before all review checks are completed."
            )

    _persist_paper(paper_id)
    return _build_paper_out(paper)


def _archive_reviewers_and_start_round(paper: dict, paper_id: str):
    """Archive current reviewers into past_round_reviewers and reset for new round."""
    current_round = paper.get("round", 1)
    current_reviewer_ids = paper.get("reviewer_ids", [])

    if current_reviewer_ids:
        past_rounds = paper.get("past_round_reviewers", [])
        # Check if there's already an entry for this round
        existing = next((r for r in past_rounds if r.get("round") == current_round), None)
        if existing:
            existing_ids = set(existing.get("reviewer_ids", []))
            existing_ids.update(current_reviewer_ids)
            existing["reviewer_ids"] = list(existing_ids)
        else:
            past_rounds.append({
                "round": current_round,
                "reviewer_ids": list(current_reviewer_ids),
            })
        paper["past_round_reviewers"] = past_rounds

        past = set(paper.get("past_round_reviewer_ids", []))
        past.update(current_reviewer_ids)
        paper["past_round_reviewer_ids"] = list(past)

    paper["round"] = current_round + 1
    paper["reviewer_ids"] = []
    paper["reviewer_assignments"] = {}
    paper["reviewer_completions"] = {}
    paper["requests"] = {}
    paper["declined_reviewer_ids"] = []
    paper["author_submission_request"] = None
    paper["review_started_at"] = None
    paper["response_deadline"] = None
    paper["deadline_date"] = None
    paper["reviewer_assignment_by"] = {}
    paper["ai_review_done"] = False
    paper["reference_check_done"] = False
    paper["format_check_done"] = False
    remove_all_review_deadlines_for_paper(paper_id)
    remove_response_deadline(paper_id)
    from app.paper.paper_calendar_service import remove_paper_deadline_event
    remove_paper_deadline_event(paper_id)


def record_round_outcome(
    paper_id: str,
    decision: str,
    venue: str | None,
    actor_user_id: str,
    actor_email: str | None,
) -> PaperOut:
    """Record outcome after review_done: accepted / rejected / change_required."""
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")

    paper = _papers[paper_id]
    _require_paper_role(paper, actor_user_id, actor_email, {"host", "author"})

    if _normalize_status(paper.get("status")) != "review_done":
        raise HTTPException(
            status_code=400,
            detail="Outcome can only be recorded when the paper is in 'Review Done' state."
        )

    paper_title = paper.get("title", "Untitled")

    # Store venue if provided
    if venue:
        paper["venue"] = venue

    if decision == "accepted":
        paper["status"] = "accepted"
        _notify_users(paper.get("author_ids", []), "event",
                      f"Venue Decision: '{paper_title}' has been ACCEPTED!")

    elif decision == "rejected":
        paper["status"] = "rejected"
        _notify_users(paper.get("author_ids", []), "event",
                      f"Venue Decision: '{paper_title}' was rejected.")

    elif decision == "change_required":
        paper["status"] = "change_required"
        _notify_users(paper.get("author_ids", []), "event",
                      f"Venue Decision: '{paper_title}' requires changes.")

    _persist_paper(paper_id)
    return _build_paper_out(paper)


def start_new_round(
    paper_id: str,
    actor_user_id: str,
    actor_email: str | None,
) -> PaperOut:
    """Start a new review round after rejected / change_required outcome."""
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")

    paper = _papers[paper_id]
    _require_paper_role(paper, actor_user_id, actor_email, {"host", "author"})

    current_status = _normalize_status(paper.get("status"))
    if current_status not in ("rejected", "change_required"):
        raise HTTPException(
            status_code=400,
            detail="A new round can only be started after a 'rejected' or 'change_required' outcome."
        )

    _archive_reviewers_and_start_round(paper, paper_id)
    paper["status"] = "reviewer_assignment"

    _persist_paper(paper_id)
    return _build_paper_out(paper)


# ---------------------------------------------------------------------------
# Legacy endpoints kept for backward compatibility (submission request flow)
# ---------------------------------------------------------------------------

def create_author_submission_request(
    paper_id: str,
    actor_user_id: str,
    actor_email: str | None,
) -> PaperOut:
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")

    paper = _papers[paper_id]
    _require_paper_role(paper, actor_user_id, actor_email, {"author"})
    if _normalize_status(paper.get("status")) != "review_done":
        raise HTTPException(
            status_code=400,
            detail="Submission request can only be sent when the paper is at Review Done.",
        )

    existing = paper.get("author_submission_request")
    if existing and existing.get("status") == "pending":
        raise HTTPException(status_code=400, detail="A submission request is already pending host approval.")

    paper["author_submission_request"] = {
        "requested_by_user_id": actor_user_id,
        "requested_by_name": _display_name_for_user_id(actor_user_id),
        "status": "pending",
        "requested_at": datetime.utcnow().isoformat(),
        "resolved_at": None,
    }
    _persist_paper(paper_id)
    return _build_paper_out(paper)


def resolve_author_submission_request(
    paper_id: str,
    accept: bool,
    actor_user_id: str,
    actor_email: str | None,
) -> PaperOut:
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")

    paper = _papers[paper_id]
    _require_paper_role(paper, actor_user_id, actor_email, {"host"})

    req = paper.get("author_submission_request")
    if not req or req.get("status") != "pending":
        raise HTTPException(status_code=404, detail="No pending submission request found.")

    req["status"] = "approved" if accept else "rejected"
    req["resolved_at"] = datetime.utcnow().isoformat()

    paper["status"] = "review_done" if accept else "in_review"
    _persist_paper(paper_id)
    return _build_paper_out(paper)


def record_submission_decision(
    paper_id: str,
    decision: str,
    actor_user_id: str,
    actor_email: str | None,
) -> PaperOut:
    """Legacy endpoint: accepts decisions from venue_decision stage onward."""
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")

    paper = _papers[paper_id]
    _require_paper_role(paper, actor_user_id, actor_email, {"host", "author"})

    current = _normalize_status(paper.get("status"))
    if current not in ("venue_decision", "review_done", "submitted"):
        raise HTTPException(
            status_code=400,
            detail="Paper must be in 'Venue Decision' or 'Review Done' state to record a venue decision."
        )

    return record_round_outcome(paper_id, decision, None, actor_user_id, actor_email)
