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

from app.paper.paper_store import (
    _papers, _reviewers, _notifications, _persist_state_to_repository, 
    _persist_paper, _persist_calendar_events_for_paper, _today_str, _get_reviewer_info
)
from app.paper.paper_utils import _require_paper_role, _refresh_status_from_checklist, _normalize_status, _notify_users
from app.paper.paper_core_service import _build_paper_out, get_paper
from app.paper.paper_calendar_service import _validate_deadline_not_before_today, _validate_deadline_not_after_paper, upsert_reviewer_deadline, remove_reviewer_deadline, update_review_deadline

def get_paper_reviewers(paper_id: str) -> list[ReviewerInfo]:
    paper = get_paper(paper_id)
    return paper.reviewers


def get_reviewer_stats(reviewer_id: str, lab_id: str | None = None) -> ReviewerStats:
    reviewer = _get_reviewer_info(reviewer_id)
    if not reviewer:
        raise HTTPException(status_code=404, detail=f"Reviewer '{reviewer_id}' not found")

    # Find all papers that include this reviewer
    assigned_papers = [
        _build_paper_out(p)
        for p in _papers.values()
        if reviewer_id in p["reviewer_ids"]
        if not (lab_id is not None and p.get("lab_id") != lab_id)
    ]

    active_count = sum(1 for p in assigned_papers if p.status in ["waiting", "reviewing", "review_done"])

    return ReviewerStats(
        reviewer_id=reviewer["id"],
        name=reviewer["name"],
        avatar=reviewer["avatar"],
        email=reviewer["email"],
        active_paper_count=active_count,
        papers=assigned_papers,
    )


def assign_reviewer(paper_id: str, reviewer_id: str, deadline_date: str) -> PaperOut:
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")
    
    reviewer = _get_reviewer_info(reviewer_id)
    if not reviewer:
        initials = "".join(part[:1] for part in reviewer_id.split("-") if part)[:2].upper() or "RV"
        reviewer = {
            "id": reviewer_id,
            "name": reviewer_id,
            "avatar": initials,
            "email": "",
        }
        _reviewers[reviewer_id] = reviewer

    paper = _papers[paper_id]

    paper["status"] = _normalize_status(paper.get("status"))

    # An author cannot review their own paper
    if reviewer_id in paper.get("author_ids", []):
        raise HTTPException(
            status_code=400,
            detail="An author of the paper cannot be assigned as its reviewer."
        )
    if reviewer["name"] in paper.get("authors", []):
        raise HTTPException(
            status_code=400,
            detail="An author of the paper cannot be assigned as its reviewer."
        )

    if reviewer_id in paper.get("past_round_reviewer_ids", []):
        raise HTTPException(
            status_code=400,
            detail="This reviewer already reviewed the paper in a previous round. Please assign a different reviewer."
        )

    _validate_deadline_not_before_today(deadline_date)
    _validate_deadline_not_after_paper(paper_id, deadline_date)

    if reviewer_id not in paper.get("reviewer_ids", []):
        if "reviewer_ids" not in paper:
            paper["reviewer_ids"] = []
        paper["reviewer_ids"].append(reviewer_id)

    if "reviewer_assignments" not in paper:
        paper["reviewer_assignments"] = {}
    if reviewer_id not in paper["reviewer_assignments"]:
        paper["reviewer_assignments"][reviewer_id] = _today_str()

    upsert_reviewer_deadline(paper_id, reviewer_id, deadline_date)
    _persist_paper(paper_id)
    _persist_calendar_events_for_paper(paper_id)

    # Notify reviewer in the shared notifications panel.
    _notify_users(
        [reviewer_id],
        "task",
        f"Task assigned: Review '{paper['title']}' by {deadline_date}.",
    )

    return _build_paper_out(paper)


def unassign_reviewer(paper_id: str, reviewer_id: str) -> PaperOut:
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")
    
    # We allow unassigning even if reviewer info is missing from repo (just in case)
    paper = _papers[paper_id]

    paper = _papers[paper_id]
    if reviewer_id in paper["reviewer_ids"]:
        paper["reviewer_ids"].remove(reviewer_id)
        remove_reviewer_deadline(paper_id, reviewer_id)
        if "reviewer_completions" in paper:
            paper["reviewer_completions"].pop(reviewer_id, None)
        # Notify the reviewer that they were unassigned
        msg = f"You have been unassigned from the paper '{paper['title']}' by the host."
        _notifications.append({
            "id": str(uuid.uuid4()),
            "reviewer_id": reviewer_id,
            "message": msg,
            "paper_id": None,
            "created_at": datetime.utcnow(),
            "read": False
        })

    _persist_paper(paper_id)
    _persist_calendar_events_for_paper(paper_id)

    return _build_paper_out(paper)


def mark_reviewer_completion(
    paper_id: str,
    reviewer_id: str,
    req: ReviewerCompletionRequest,
) -> PaperOut:
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")
    
    # Validation of reviewer existence is optional here since they are already assigned,
    # but we keep it for consistency.
    if not _get_reviewer_info(reviewer_id):
        raise HTTPException(status_code=404, detail=f"Reviewer '{reviewer_id}' not found")

    paper = _papers[paper_id]
    if reviewer_id not in paper.get("reviewer_ids", []):
        raise HTTPException(status_code=400, detail="Reviewer is not assigned to this paper")

    if "reviewer_completions" not in paper:
        paper["reviewer_completions"] = {}
    paper["reviewer_completions"][reviewer_id] = req.completed

    reviewer_ids = paper.get("reviewer_ids", [])
    all_completed = len(reviewer_ids) > 0 and all(
        paper["reviewer_completions"].get(rid, False) for rid in reviewer_ids
    )

    if all_completed:
        _refresh_status_from_checklist(paper)
    elif _normalize_status(paper.get("status")) == "review_done":
        paper["status"] = "reviewing"

    _persist_paper(paper_id)

    return _build_paper_out(paper)
def create_reviewer_request(paper_id: str, reviewer_id: str, req: ReviewerRequestCreate) -> PaperOut:
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")
    
    reviewer = _get_reviewer_info(reviewer_id)
    if not reviewer:
        raise HTTPException(status_code=404, detail=f"Reviewer '{reviewer_id}' not found")

    paper = _papers[paper_id]
    if reviewer_id not in paper.get("reviewer_ids", []):
        raise HTTPException(status_code=400, detail="Reviewer is not assigned to this paper")

    if req.type == "reschedule":
        if not req.requested_date:
            raise HTTPException(status_code=400, detail="Requested date is required for reschedule requests")
        _validate_deadline_not_after_paper(paper_id, req.requested_date)

    if "requests" not in paper:
        paper["requests"] = {}

    paper["requests"][reviewer_id] = {
        "type": req.type,
        "reason": req.reason,
        "requested_date": req.requested_date,
        "status": "pending"
    }
    _persist_paper(paper_id)

    if req.type == "decline":
        reviewer_name = reviewer.get("name", reviewer_id)
        reason_text = (req.reason or "No reason provided").strip()
        host_message = (
            f"Reviewer {reviewer_name} declined review for '{paper['title']}'. "
            f"Reason: {reason_text}"
        )
        # Host identity is not explicitly stored in this in-memory paper model;
        # notify paper owners (author_ids) so the host view can surface the event.
        recipients = [uid for uid in paper.get("author_ids", []) if uid != reviewer_id]
        _notify_users(recipients, "task", host_message)

    return _build_paper_out(paper)


def resolve_reviewer_request(paper_id: str, reviewer_id: str, accept: bool) -> PaperOut:
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")

    paper = _papers[paper_id]
    if "requests" not in paper or reviewer_id not in paper["requests"]:
        raise HTTPException(status_code=404, detail="No request found for this reviewer")

    req = paper["requests"][reviewer_id]
    req_type = req["type"]

    if accept:
        req["status"] = "approved"
        if req_type == "decline":
            if reviewer_id in paper.get("reviewer_ids", []):
                paper["reviewer_ids"].remove(reviewer_id)
            if "declined_reviewer_ids" not in paper:
                paper["declined_reviewer_ids"] = []
            if reviewer_id not in paper["declined_reviewer_ids"]:
                paper["declined_reviewer_ids"].append(reviewer_id)
            remove_reviewer_deadline(paper_id, reviewer_id)
        elif req_type == "reschedule":
            requested_date = req.get("requested_date")
            if not requested_date:
                raise HTTPException(status_code=400, detail="Reschedule request has no requested date")
            _validate_deadline_not_after_paper(paper_id, requested_date)
            update_review_deadline(paper_id, reviewer_id, requested_date)
        
        msg = f"Your request to {req_type} the paper '{paper['title']}' has been accepted by the host."
    else:
        req["status"] = "rejected"
        msg = f"Your request to {req_type} the paper '{paper['title']}' has been rejected by the host. Please continue your review or contact the host."

    _notifications.append({
        "id": str(uuid.uuid4()),
        "reviewer_id": reviewer_id,
        "message": msg,
        "paper_id": paper_id,
        "created_at": datetime.utcnow(),
        "read": False
    })
    _persist_paper(paper_id)
    _persist_calendar_events_for_paper(paper_id)

    return _build_paper_out(paper)


def get_reviewer_notifications(reviewer_id: str) -> list[UserNotification]:
    if not _get_reviewer_info(reviewer_id):
        raise HTTPException(status_code=404, detail=f"Reviewer '{reviewer_id}' not found")
    
    return [
        UserNotification(**n) 
        for n in _notifications 
        if n["reviewer_id"] == reviewer_id and not n["read"]
    ]


def dismiss_notification(reviewer_id: str, notification_id: str):
    found = False
    for n in _notifications:
        if n["reviewer_id"] == reviewer_id and n["id"] == notification_id:
            n["read"] = True
            found = True
            break
    if not found:
        raise HTTPException(status_code=404, detail="Notification not found")
    return {"status": "success"}
