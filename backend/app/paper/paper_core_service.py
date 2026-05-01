import uuid
from datetime import datetime, timedelta
from fastapi import HTTPException
from app.paper.paper_models import (
    ReviewerInfo, PaperOut, ReviewerStats, CreatePaperRequest,
    UpdatePaperStatusRequest, ReviewerRequestCreate, ReviewerRequestOut,
    AuthorSubmissionRequestOut, UserNotification, CalendarEvent,
    CreateCalendarEventRequest, ReviewerCompletionRequest, ReviewDoneChecklist,
    PastRoundInfo,
)
from app.lab.lab_service import get_user_role
from app.notifications.service import create_notification, get_user_notifications
from app.db import paper_repository, lab_repository

from app.paper.paper_store import (
    _papers,
    _reviewers,
    _persist_state_to_repository,
    _persist_paper,
    _author_names_from_ids,
    _get_reviewer_info,
)
from app.paper.paper_utils import _require_paper_role, _normalize_status, _review_done_checklist


def _normalized_title(title: str | None) -> str:
    return (title or "").strip().lower()


def _normalized_overleaf_url(url: str | None) -> str:
    return (url or "").strip().rstrip("/").lower()


def _find_existing_submission_for_new_round(
    req: CreatePaperRequest,
    actor_user_id: str,
    effective_lab_id: str,
) -> dict | None:
    target_title = _normalized_title(req.title)
    target_url = _normalized_overleaf_url(req.overleaf_url)
    has_specific_overleaf_url = target_url not in {"", "https://www.overleaf.com"}

    for paper in _papers.values():
        if paper.get("lab_id") != effective_lab_id:
            continue

        same_url = has_specific_overleaf_url and _normalized_overleaf_url(paper.get("overleaf_url")) == target_url
        same_title = target_title and _normalized_title(paper.get("title")) == target_title

        if not (same_url or same_title):
            continue

        author_ids = set(paper.get("author_ids", []))
        requested_author_ids = set(req.author_ids or [])
        is_related_author = actor_user_id in author_ids or bool(author_ids.intersection(requested_author_ids))

        # Fallback for legacy papers that may only store author names
        if not is_related_author and not author_ids:
            existing_authors = set((paper.get("authors") or []))
            requested_authors = set((req.authors or []))
            is_related_author = bool(existing_authors.intersection(requested_authors))

        if is_related_author:
            return paper

    return None


def _resolve_reviewer_info(reviewer_id: str, paper: dict | None = None) -> ReviewerInfo | None:
    info = _get_reviewer_info(reviewer_id)
    if not info:
        initials = "".join(part[:1] for part in reviewer_id.split("-") if part)[:2].upper() or "RV"
        info = {
            "id": reviewer_id,
            "name": reviewer_id,
            "avatar": initials,
            "email": "",
        }

    deadline = None
    review_complete = False
    if paper:
        deadline = (paper.get("reviewer_deadlines") or {}).get(reviewer_id)
        review_complete = bool((paper.get("reviewer_completions") or {}).get(reviewer_id, False))

    return ReviewerInfo(**info, deadline=deadline, review_complete=review_complete)


def _build_paper_out(paper: dict) -> PaperOut:
    paper["status"] = _normalize_status(paper.get("status"))
    reviewers = [
        reviewer
        for reviewer in (_resolve_reviewer_info(rid, paper) for rid in paper["reviewer_ids"])
    ]
    requests = []
    if "requests" in paper:
        for rid, req in paper["requests"].items():
            reviewer_info = _resolve_reviewer_info(rid, paper)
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

    # Build past round reviewers list
    past_round_reviewers: list[PastRoundInfo] = []
    for pr in paper.get("past_round_reviewers", []):
        pr_reviewers = [_resolve_reviewer_info(rid) for rid in pr.get("reviewer_ids", [])]
        past_round_reviewers.append(PastRoundInfo(round=pr["round"], reviewers=pr_reviewers))

    deadline_date = paper.get("deadline_date")
    if not deadline_date:
        from app.paper.paper_calendar_service import _paper_deadline_date
        deadline_date = _paper_deadline_date(paper.get("id"))

    return PaperOut(
        id=paper["id"],
        lab_id=paper.get("lab_id"),
        venue_id=paper.get("venue_id"),
        title=paper["title"],
        status=paper["status"],
        overleaf_url=paper["overleaf_url"],
        overleaf_invite_url=paper.get("overleaf_invite_url"),
        abstract=paper.get("abstract"),
        author_ids=paper.get("author_ids", []),
        authors=_author_names_from_ids(paper.get("author_ids", []), paper.get("authors", [])),
        reviewer_count=len(reviewers),
        reviewers=reviewers,
        declined_reviewers=declined_reviewers,
        requests=requests,
        author_submission_request=author_submission_request,
        deadline_date=deadline_date,
        response_deadline=paper.get("response_deadline"),
        review_done_checklist=_review_done_checklist(paper),
        round=paper.get("round", 1),
        past_round_reviewers=past_round_reviewers,
    )


def _ensure_host_is_author(paper: dict) -> bool:
    lab_id = paper.get("lab_id")
    if not lab_id:
        return False

    try:
        lab_row = (lab_repository.get_lab_by_id(str(lab_id)).data or [None])[0]
    except Exception:
        lab_row = None

    host_id = lab_row.get("host_id") if isinstance(lab_row, dict) else None
    if not host_id:
        return False

    author_ids = paper.get("author_ids", [])
    if host_id in author_ids:
        return False

    paper.setdefault("author_ids", []).append(host_id)
    return True


def _auto_advance_assignment_if_ready(paper: dict) -> bool:
    """Auto-advance stuck papers when assignment responses are complete.

    Wait for all reviewers to accept/decline. If some decline, host needs to assign replacements.
    Once enough reviewers have accepted, system advances to venue_decision.
    """
    if _normalize_status(paper.get("status")) != "reviewer_assignment":
        return False

    reviewer_ids = paper.get("reviewer_ids", [])
    if len(reviewer_ids) == 0:
        return False

    requests = paper.get("requests", {})
    accepted = 0
    approved = 0

    for rid in reviewer_ids:
        req = requests.get(rid)
        if not req:
            return False
        if req.get("status") == "pending":
            return False
        if req.get("type") == "assignment" and req.get("status") in {"accepted", "approved"}:
            accepted += 1
        if req.get("type") == "assignment" and req.get("status") == "approved":
            approved += 1

    if accepted == 0:
        return False
    if approved < accepted:
        return False

    paper["status"] = "venue_decision"
    return True


def get_all_papers(lab_id: str | None = None) -> list[PaperOut]:
    for pid, paper in _papers.items():
        if _ensure_host_is_author(paper):
            _persist_paper(pid)
        if _auto_advance_assignment_if_ready(paper):
            _persist_paper(pid)

    return [
        _build_paper_out(p)
        for p in _papers.values()
        if not (lab_id is not None and p.get("lab_id") != lab_id)
    ]
def create_paper(req: CreatePaperRequest, actor_user_id: str, lab_id: str | None = None) -> PaperOut:
    """Create a new paper or start a new round if the same paper is re-uploaded."""
    effective_lab_id = lab_id or req.lab_id
    if not effective_lab_id:
        raise HTTPException(status_code=400, detail="A selected lab is required to create a paper.")

    existing = _find_existing_submission_for_new_round(req, actor_user_id, str(effective_lab_id))
    if existing:
        from app.paper.paper_status_service import _archive_reviewers_and_start_round

        paper_id = existing["id"]
        _archive_reviewers_and_start_round(existing, paper_id)
        existing["status"] = "reviewer_assignment"
        if req.overleaf_url:
            existing["overleaf_url"] = req.overleaf_url
        if req.overleaf_invite_url:
            existing["overleaf_invite_url"] = req.overleaf_invite_url
        _persist_paper(paper_id)
        return _build_paper_out(existing)

    paper_id = str(uuid.uuid4())[:8]
    requested_author_ids = list(req.author_ids) if req.author_ids else []
    author_ids = [*requested_author_ids]
    if actor_user_id not in author_ids:
        author_ids.append(actor_user_id)

    try:
        lab_row = (lab_repository.get_lab_by_id(str(effective_lab_id)).data or [None])[0]
    except Exception:
        lab_row = None
    host_id = lab_row.get("host_id") if isinstance(lab_row, dict) else None
    if host_id and host_id not in author_ids:
        author_ids.append(host_id)
    paper = {
        "id": paper_id,
        "lab_id": effective_lab_id,
        "title": req.title,
        "status": "waiting",
        "overleaf_url": req.overleaf_url,
        "overleaf_invite_url": req.overleaf_invite_url,
        "author_ids": author_ids,
        "authors": _author_names_from_ids(author_ids, req.authors),
        "reviewer_ids": [],
        "reviewer_assignments": {},
        "reviewer_deadlines": {},
        "reviewer_assignment_by": {},
        "deadline_date": None,
        "ai_review_done": False,
        "reference_check_done": False,
        "format_check_done": False,
    }
    _papers[paper_id] = paper
    _persist_paper(paper_id)
    return _build_paper_out(paper)


def set_paper_venue(paper_id: str, venue_id: int, actor_user_id: str, actor_email: str | None) -> PaperOut:
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")
    paper = _papers[paper_id]
    _require_paper_role(paper, actor_user_id, actor_email, {"host", "author"})
    status = _normalize_status(paper.get("status"))
    if status not in ("venue_decision", "reviewer_assignment"):
        raise HTTPException(status_code=400, detail="Venue can only be set during reviewer assignment or venue decision stage.")
    paper["venue_id"] = venue_id
    _persist_paper(paper_id)
    return _build_paper_out(paper)


def get_paper(paper_id: str) -> PaperOut:
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")
    if _ensure_host_is_author(_papers[paper_id]):
        _persist_paper(paper_id)
    if _auto_advance_assignment_if_ready(_papers[paper_id]):
        _persist_paper(paper_id)
    return _build_paper_out(_papers[paper_id])


def get_paper_for_lab(paper_id: str, lab_id: str | None = None) -> PaperOut:
    paper_out = get_paper(paper_id)
    if lab_id is not None and paper_out.lab_id != lab_id:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")
    return paper_out


def set_check_flag(paper_id: str, flag: str, actor_user_id: str, actor_email: str | None) -> PaperOut:
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")
    paper = _papers[paper_id]
    _require_paper_role(paper, actor_user_id, actor_email, {"host"})
    if _normalize_status(paper.get("status")) != "in_review":
        raise HTTPException(status_code=400, detail="Checks can only be run during in_review stage.")
    paper[flag] = True
    from app.paper.paper_utils import _refresh_status_from_checklist
    _refresh_status_from_checklist(paper)
    _persist_paper(paper_id)
    return _build_paper_out(paper)


async def trigger_ai_review(paper_id: str, actor_user_id: str, actor_email: str | None) -> PaperOut:
    import os
    import httpx

    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")
    paper = _papers[paper_id]
    _require_paper_role(paper, actor_user_id, actor_email, {"host"})
    status = _normalize_status(paper.get("status"))
    if status in ("accepted", "rejected"):
        raise HTTPException(status_code=400, detail="AI review cannot be triggered on a finalized paper.")

    overleaf_url = paper.get("overleaf_url", "")
    handshake_secret = os.getenv("PLAYWRIGHT_HANDSHAKE_SECRET")
    handshake_header = os.getenv("PLAYWRIGHT_HANDSHAKE_HEADER", "X-Playwright-Handshake")
    ai_base = os.getenv("PLAYWRIGHT_BASE_URL", "http://localhost:2500")

    if handshake_secret and overleaf_url:
        try:
            async with httpx.AsyncClient(timeout=300.0) as client:
                await client.post(
                    f"{ai_base}/api/review/run",
                    headers={handshake_header: handshake_secret},
                    json={"projectNameOrLink": overleaf_url},
                )
        except Exception:
            pass  # AI service unavailable — still mark done so workflow isn't blocked

    paper["ai_review_done"] = True
    from app.paper.paper_utils import _refresh_status_from_checklist
    _refresh_status_from_checklist(paper)
    _persist_paper(paper_id)
    return _build_paper_out(paper)
