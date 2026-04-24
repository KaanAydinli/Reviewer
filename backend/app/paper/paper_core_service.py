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
    _papers,
    _reviewers,
    _persist_state_to_repository,
    _persist_paper,
    _author_names_from_ids,
    _get_reviewer_info,
)
from app.paper.paper_utils import _require_paper_role, _normalize_status, _review_done_checklist


def _resolve_reviewer_info(reviewer_id: str) -> ReviewerInfo | None:
    info = _get_reviewer_info(reviewer_id)
    if not info:
        initials = "".join(part[:1] for part in reviewer_id.split("-") if part)[:2].upper() or "RV"
        info = {
            "id": reviewer_id,
            "name": reviewer_id,
            "avatar": initials,
            "email": "",
        }
    return ReviewerInfo(**info)


def _build_paper_out(paper: dict) -> PaperOut:
    paper["status"] = _normalize_status(paper.get("status"))
    reviewers = [
        reviewer
        for reviewer in (_resolve_reviewer_info(rid) for rid in paper["reviewer_ids"])
    ]
    requests = []
    if "requests" in paper:
        for rid, req in paper["requests"].items():
            reviewer_info = _resolve_reviewer_info(rid)
            requests.append(ReviewerRequestOut(
                type=req["type"],
                reason=req["reason"],
                requested_date=req.get("requested_date"),
                status=req["status"],
                reviewer_info=reviewer_info
            ))

    declined_reviewers = [
        reviewer
        for reviewer in (_resolve_reviewer_info(rid) for rid in paper.get("declined_reviewer_ids", []))
    ]

    author_submission_request = None
    raw_submission_req = paper.get("author_submission_request")
    if raw_submission_req:
        author_submission_request = AuthorSubmissionRequestOut(
            requested_by_user_id=raw_submission_req["requested_by_user_id"],
            requested_by_name=raw_submission_req["requested_by_name"],
            status=raw_submission_req["status"],
            requested_at=raw_submission_req["requested_at"],
            resolved_at=raw_submission_req.get("resolved_at"),
        )

    return PaperOut(
        id=paper["id"],
        lab_id=paper.get("lab_id"),
        title=paper["title"],
        status=paper["status"],
        overleaf_url=paper["overleaf_url"],
        abstract=paper.get("abstract"),
        author_ids=paper.get("author_ids", []),
        authors=_author_names_from_ids(paper.get("author_ids", []), paper.get("authors", [])),
        reviewer_count=len(reviewers),
        reviewers=reviewers,
        declined_reviewers=declined_reviewers,
        requests=requests,
        author_submission_request=author_submission_request,
        deadline_date=paper.get("deadline_date"),
        review_done_checklist=_review_done_checklist(paper),
    )
def get_all_papers(exclude_drafts: bool = False, lab_id: str | None = None) -> list[PaperOut]:
    """Return all papers. exclude_drafts is kept for backward compatibility."""
    return [
        _build_paper_out(p)
        for p in _papers.values()
        if not (lab_id is not None and p.get("lab_id") != lab_id)
        if not (exclude_drafts and _normalize_status(p.get("status")) == "draft")
    ]
def create_paper(req: CreatePaperRequest, actor_user_id: str, lab_id: str | None = None) -> PaperOut:
    """Create a new paper in waiting_review stage."""
    effective_lab_id = lab_id or req.lab_id
    if not effective_lab_id:
        raise HTTPException(status_code=400, detail="A selected lab is required to create a paper.")

    paper_id = str(uuid.uuid4())[:8]
    requested_author_ids = list(req.author_ids) if req.author_ids else []
    author_ids = [*requested_author_ids]
    if actor_user_id not in author_ids:
        author_ids.append(actor_user_id)
    paper = {
        "id": paper_id,
        "lab_id": effective_lab_id,
        "title": req.title,
        "status": "waiting",
        "overleaf_url": req.overleaf_url,
        "abstract": req.abstract,
        "author_ids": author_ids,
        "authors": _author_names_from_ids(author_ids, req.authors),
        "reviewer_ids": [],
        "deadline_date": None,
        "ai_review_done": False,
        "reference_check_done": False,
        "format_check_done": False,
    }
    _papers[paper_id] = paper
    _persist_paper(paper_id)
    return _build_paper_out(paper)


def get_paper(paper_id: str) -> PaperOut:
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")
    return _build_paper_out(_papers[paper_id])


def get_paper_for_lab(paper_id: str, lab_id: str | None = None) -> PaperOut:
    paper_out = get_paper(paper_id)
    if lab_id is not None and paper_out.lab_id != lab_id:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")
    return paper_out
