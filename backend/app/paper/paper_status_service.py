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
from app.notifications.service import create_notification, get_user_notifications
from app.db import paper_repository

from app.paper.paper_store import _papers, _persist_state_to_repository, _persist_paper, _today_str, _display_name_for_user_id
from app.paper.paper_calendar_service import upsert_paper_deadline_range, remove_all_review_deadlines_for_paper
from app.paper.paper_utils import _require_paper_role, _normalize_status, _review_done_checklist, _refresh_status_from_checklist, _notify_users
from app.paper.paper_core_service import _build_paper_out

def update_paper_status(
    paper_id: str,
    req: UpdatePaperStatusRequest,
    actor_user_id: str,
    actor_email: str | None,
) -> PaperOut:
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")
    
    # Normalize aliases sent by the frontend (e.g. "waiting" is our canonical term now)
    normalized = _normalize_status(req.status)
    if normalized not in ["draft", "waiting", "reviewing", "review_done", "submitted", "accepted", "rejected"]:
        raise HTTPException(status_code=400, detail=f"Invalid status: {req.status}")

    paper = _papers[paper_id]
    _require_paper_role(paper, actor_user_id, actor_email, {"host", "author"})

    if normalized == "reviewing" and len(paper.get("reviewer_ids", [])) == 0:
        raise HTTPException(
            status_code=400,
            detail="Cannot transition to 'In Review'. Please assign at least 1 reviewer first."
        )

    prev_status = _normalize_status(paper.get("status"))

    # Prevent backward transitions: once in reviewing or beyond, cannot go back to waiting/draft
    STAGE_ORDER = ["draft", "waiting", "reviewing", "review_done", "submitted", "accepted", "rejected"]
    prev_idx = STAGE_ORDER.index(prev_status) if prev_status in STAGE_ORDER else 0
    target_idx = STAGE_ORDER.index(normalized) if normalized in STAGE_ORDER else 0
    if target_idx < prev_idx and prev_idx >= STAGE_ORDER.index("reviewing"):
        raise HTTPException(
            status_code=400,
            detail=f"Cannot move paper back to '{normalized}' from '{prev_status}'."
        )

    paper["status"] = normalized

    if normalized == "reviewing" and prev_status != "reviewing":
        paper["review_started_at"] = _today_str()
        upsert_paper_deadline_range(paper_id)

    # If paper goes back to waiting, we treat it as a new revision round.
    if normalized == "waiting" and prev_status != "waiting":
        # Only clear reviewers if we're actually transitioning from a later stage back to waiting
        current_reviewers = paper.get("reviewer_ids", [])
        if current_reviewers:
            past = set(paper.get("past_round_reviewer_ids", []))
            past.update(current_reviewers)
            paper["past_round_reviewer_ids"] = list(past)
        
        paper["reviewer_ids"] = []
        paper["reviewer_assignments"] = {}
        paper["reviewer_completions"] = {}
        # Also remove all child deadlines ONLY when starting a new round
        remove_all_review_deadlines_for_paper(paper_id)

    if normalized == "review_done":
        checklist = _review_done_checklist(paper)
        if not (checklist.ai_review_done and checklist.reference_check_done and checklist.format_check_done and checklist.reviewer_review_done):
            raise HTTPException(status_code=400, detail="Cannot set review_done before all review checks are completed.")

    _persist_paper(paper_id)
        
    return _build_paper_out(paper)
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
        "requested_at": datetime.utcnow(),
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
    req["resolved_at"] = datetime.utcnow()

    if not accept:
        paper["status"] = "reviewing"
        _persist_paper(paper_id)
        return _build_paper_out(paper)

    paper["status"] = "review_done"
    _persist_paper(paper_id)

    return _build_paper_out(paper)


def record_submission_decision(
    paper_id: str,
    decision: str,
    actor_user_id: str,
    actor_email: str | None,
) -> PaperOut:
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")
        
    paper = _papers[paper_id]
    _require_paper_role(paper, actor_user_id, actor_email, {"host", "author"})
    
    if _normalize_status(paper.get("status")) != "submitted":
        raise HTTPException(status_code=400, detail="Paper must be in 'submitted' state to record a venue decision.")
        
    paper_title = paper.get("title", "Untitled")
    
    if decision == "accepted":
        paper["status"] = "accepted"
        msg = f"Venue Decision: '{paper_title}' has been ACCEPTED!"
        _notify_users(paper.get("author_ids", []), "event", msg)
        
    elif decision == "rejected":
        paper["status"] = "rejected"
        msg = f"Venue Decision: '{paper_title}' was rejected."
        _notify_users(paper.get("author_ids", []), "event", msg)
        
    elif decision == "change_required":
        paper["status"] = "draft"
        
        # Archive current reviewers to past memory to prevent re-assignment in following round
        current_reviewers = paper.get("reviewer_ids", [])
        if current_reviewers:
            past = set(paper.get("past_round_reviewer_ids", []))
            past.update(current_reviewers)
            paper["past_round_reviewer_ids"] = list(past)
            
        paper["reviewer_ids"] = []
        paper["reviewer_assignments"] = {}
        paper["reviewer_completions"] = {}
        
        from app.paper.paper_calendar_service import remove_all_review_deadlines_for_paper
        remove_all_review_deadlines_for_paper(paper_id)
        
        msg = f"Venue Decision: '{paper_title}' requires changes! The paper has been returned to authors for revision (Draft state)."
        _notify_users(paper.get("author_ids", []), "event", msg)

    _persist_paper(paper_id)
    return _build_paper_out(paper)
