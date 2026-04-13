import uuid
from app.paper.paper_models import (
    ReviewerInfo, PaperOut, ReviewerStats, CreatePaperRequest, 
    UpdatePaperStatusRequest, ReviewerRequestCreate, ReviewerRequestOut,
    UserNotification, CalendarEvent, CreateCalendarEventRequest
)
from fastapi import HTTPException
from datetime import datetime
import uuid


def _today_str() -> str:
    return datetime.utcnow().strftime("%Y-%m-%d")


def _parse_date(date_str: str) -> datetime:
    try:
        return datetime.strptime(date_str, "%Y-%m-%d")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Date must be in YYYY-MM-DD format") from exc


def _paper_deadline_date(paper_id: str) -> str | None:
    paper = _papers.get(paper_id)
    if not paper:
        return None
    if paper.get("deadline_date"):
        return paper.get("deadline_date")
    for ev in _calendar_events:
        if ev.get("paper_id") == paper_id and ev.get("type") == "paper_deadline":
            return ev.get("date")
    return None


def _validate_deadline_not_after_paper(paper_id: str, candidate_date: str):
    paper_deadline = _paper_deadline_date(paper_id)
    if not paper_deadline:
        return
    if _parse_date(candidate_date) > _parse_date(paper_deadline):
        raise HTTPException(
            status_code=400,
            detail=f"Reviewer deadline cannot be later than paper deadline ({paper_deadline}).",
        )


def _validate_deadline_not_before_today(candidate_date: str):
    if _parse_date(candidate_date) < _parse_date(_today_str()):
        raise HTTPException(
            status_code=400,
            detail="Reviewer deadline cannot be earlier than today.",
        )

# ---------- In-memory data store ----------

_reviewers: dict[str, dict] = {
    "r1": {"id": "r1", "name": "Emma Wilson", "avatar": "EW", "email": "emma@lab.com"},
    "r2": {"id": "r2", "name": "James Taylor", "avatar": "JT", "email": "james@lab.com"},
    "r3": {"id": "r3", "name": "Sarah Lee", "avatar": "SL", "email": "sarah@lab.com"},
    "r4": {"id": "r4", "name": "Michael Park", "avatar": "MP", "email": "michael@lab.com"},
}

_notifications: list[dict] = []

# Calendar events store — seeded with demo events
_calendar_events: list[dict] = [
    # Paper deadlines (red)
    {"id": "ce1", "title": "Transformer Paper Deadline", "date": "2026-05-30", "type": "paper_deadline", "color": "#ef4444", "paper_id": "p1", "reviewer_id": None, "description": "Final submission deadline for the Transformer Architectures paper."},
    {"id": "ce2", "title": "Ethical AI Paper Deadline", "date": "2026-06-15", "type": "paper_deadline", "color": "#ef4444", "paper_id": "p2", "reviewer_id": None, "description": "Final submission deadline for the Ethical Considerations paper.", "range_start": "2026-05-22"},
    {"id": "ce3", "title": "Federated Learning Paper Deadline", "date": "2026-07-01", "type": "paper_deadline", "color": "#ef4444", "paper_id": "p3", "reviewer_id": None, "description": "Final submission deadline for the Federated Learning paper."},
    {"id": "ce4", "title": "Causal Inference Paper Deadline", "date": "2026-06-28", "type": "paper_deadline", "color": "#ef4444", "paper_id": "p4", "reviewer_id": None, "description": "Final submission deadline for the Causal Inference paper.", "range_start": "2026-06-04"},
    # Review deadlines (orange)
    {"id": "ce5", "title": "Review: Transformer Paper", "date": "2026-05-15", "type": "review_deadline", "color": "#f97316", "paper_id": "p1", "reviewer_id": "r1", "description": "Emma Wilson must complete review by this date.", "range_start": "2026-05-02"},
    {"id": "ce6", "title": "Review: Transformer Paper", "date": "2026-05-18", "type": "review_deadline", "color": "#f97316", "paper_id": "p1", "reviewer_id": "r2", "description": "James Taylor must complete review by this date.", "range_start": "2026-05-03"},
    {"id": "ce7", "title": "Review: Ethical AI Paper", "date": "2026-06-01", "type": "review_deadline", "color": "#f97316", "paper_id": "p2", "reviewer_id": "r3", "description": "Sarah Lee must complete review by this date.", "range_start": "2026-05-22"},
    {"id": "ce8", "title": "Review: Causal Inference Paper", "date": "2026-06-20", "type": "review_deadline", "color": "#f97316", "paper_id": "p4", "reviewer_id": "r3", "description": "Sarah Lee must complete review by this date.", "range_start": "2026-06-06"},
    {"id": "ce9", "title": "Review: Causal Inference Paper", "date": "2026-06-22", "type": "review_deadline", "color": "#f97316", "paper_id": "p4", "reviewer_id": "r4", "description": "Michael Park must complete review by this date.", "range_start": "2026-06-08"},
    # Conferences (blue)
    {"id": "ce10", "title": "NeurIPS 2026", "date": "2026-12-10", "type": "conference", "color": "#3b82f6", "paper_id": None, "reviewer_id": None, "description": "Annual Neural Information Processing Systems conference."},
    {"id": "ce11", "title": "ICML Workshop", "date": "2026-07-22", "type": "workshop", "color": "#8b5cf6", "paper_id": None, "reviewer_id": None, "description": "International Conference on Machine Learning workshop day."},
    # Meetings (green)
    {"id": "ce12", "title": "Lab Weekly Meeting", "date": "2026-04-22", "type": "meeting", "color": "#22c55e", "paper_id": None, "reviewer_id": None, "description": "Weekly lab check-in meeting."},
]

_papers: dict[str, dict] = {
    "p1": {
        "id": "p1",
        "title": "Transformer Architectures for Natural Language Understanding",
        "status": "published",
        "overleaf_url": "https://www.overleaf.com",
        "abstract": "This paper presents a comprehensive study on transformer architectures and their applications in natural language understanding tasks.",
        "authors": ["Alex Chen", "Sarah Lee", "Michael Park"],
        "reviewer_ids": ["r1", "r2"],
        "deadline_date": "2026-05-30",
    },
    "p2": {
        "id": "p2",
        "title": "Ethical Considerations in AI Decision Making Systems",
        "status": "reviewing",
        "overleaf_url": "https://www.overleaf.com",
        "abstract": "We explore the ethical implications of autonomous decision-making systems powered by artificial intelligence.",
        "authors": ["Emma Wilson", "James Taylor"],
        "reviewer_ids": ["r3"],
        "review_started_at": "2026-05-22",
        "reviewer_assignments": {"r3": "2026-05-22"},
        "deadline_date": "2026-06-15",
    },
    "p3": {
        "id": "p3",
        "title": "Federated Learning for Privacy-Preserving Medical Diagnosis",
        "status": "draft",
        "overleaf_url": "https://www.overleaf.com",
        "abstract": "A federated learning framework that enables collaborative model training without sharing sensitive patient data.",
        "authors": ["Lara Moon", "Michael Park", "Alex Chen"],
        "reviewer_ids": [],
        "deadline_date": "2026-07-01",
    },
    "p4": {
        "id": "p4",
        "title": "Causal Inference Methods in Observational Studies",
        "status": "reviewing",
        "overleaf_url": "https://www.overleaf.com",
        "abstract": "Novel methods for causal inference from observational data, with applications in social science research.",
        "authors": ["Lara Moon", "Alex Chen"],
        "reviewer_ids": ["r3", "r4"],
        "declined_reviewer_ids": [],
        "review_started_at": "2026-06-04",
        "reviewer_assignments": {"r3": "2026-06-06", "r4": "2026-06-08"},
        "deadline_date": "2026-06-28",
    },
}


# ---------- Helper ----------

def _build_paper_out(paper: dict) -> PaperOut:
    reviewers = [
        ReviewerInfo(**_reviewers[rid])
        for rid in paper["reviewer_ids"]
        if rid in _reviewers
    ]
    requests = []
    if "requests" in paper:
        for rid, req in paper["requests"].items():
            if rid in _reviewers:
                requests.append(ReviewerRequestOut(
                    type=req["type"],
                    reason=req["reason"],
                    requested_date=req.get("requested_date"),
                    status=req["status"],
                    reviewer_info=ReviewerInfo(**_reviewers[rid])
                ))

    declined_reviewers = [
        ReviewerInfo(**_reviewers[rid])
        for rid in paper.get("declined_reviewer_ids", [])
        if rid in _reviewers
    ]

    return PaperOut(
        id=paper["id"],
        title=paper["title"],
        status=paper["status"],
        overleaf_url=paper["overleaf_url"],
        abstract=paper.get("abstract"),
        authors=paper.get("authors", []),
        reviewer_count=len(reviewers),
        reviewers=reviewers,
        declined_reviewers=declined_reviewers,
        requests=requests,
        deadline_date=paper.get("deadline_date"),
    )


# ---------- Service functions ----------

def get_all_papers(exclude_drafts: bool = False) -> list[PaperOut]:
    """Return all papers. If exclude_drafts=True, draft papers are hidden (host view)."""
    return [
        _build_paper_out(p)
        for p in _papers.values()
        if not (exclude_drafts and p["status"] == "draft")
    ]


def create_paper(req: CreatePaperRequest) -> PaperOut:
    """Create a new draft paper."""
    paper_id = str(uuid.uuid4())[:8]
    paper = {
        "id": paper_id,
        "title": req.title,
        "status": "draft",
        "overleaf_url": req.overleaf_url,
        "abstract": req.abstract,
        "authors": req.authors,
        "reviewer_ids": [],
        "deadline_date": None,
    }
    _papers[paper_id] = paper
    return _build_paper_out(paper)


def get_paper(paper_id: str) -> PaperOut:
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")
    return _build_paper_out(_papers[paper_id])


def update_paper_status(paper_id: str, req: UpdatePaperStatusRequest) -> PaperOut:
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")
    
    if req.status not in ["draft", "waiting", "reviewing", "review_done", "published"]:
        raise HTTPException(status_code=400, detail=f"Invalid status: {req.status}")
    
    paper = _papers[paper_id]

    if req.status == "reviewing" and len(paper.get("reviewer_ids", [])) == 0:
        raise HTTPException(
            status_code=400,
            detail="Cannot transition to 'In Review'. Please assign at least 1 reviewer first."
        )

    prev_status = paper["status"]
    paper["status"] = req.status

    if req.status == "reviewing" and prev_status != "reviewing":
        paper["review_started_at"] = _today_str()
        upsert_paper_deadline_range(paper_id)

    # If paper leaves active review flow, clear reviewer-specific deadline events.
    if req.status in ["draft", "published"]:
        remove_all_review_deadlines_for_paper(paper_id)
        
    return _build_paper_out(paper)


def get_paper_reviewers(paper_id: str) -> list[ReviewerInfo]:
    paper = get_paper(paper_id)
    return paper.reviewers


def get_reviewer_stats(reviewer_id: str) -> ReviewerStats:
    if reviewer_id not in _reviewers:
        raise HTTPException(status_code=404, detail=f"Reviewer '{reviewer_id}' not found")

    reviewer = _reviewers[reviewer_id]

    # Find all papers that include this reviewer
    assigned_papers = [
        _build_paper_out(p)
        for p in _papers.values()
        if reviewer_id in p["reviewer_ids"]
    ]

    # Active = papers in reviewing states only (not draft/published)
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
    if reviewer_id not in _reviewers:
        raise HTTPException(status_code=404, detail=f"Reviewer '{reviewer_id}' not found")

    paper = _papers[paper_id]

    # Draft and published papers cannot have reviewers assigned
    if paper["status"] in ["draft", "published"]:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot assign reviewers to a {paper['status']} paper."
        )

    # An author cannot review their own paper
    if _reviewers[reviewer_id]["name"] in paper.get("authors", []):
        raise HTTPException(
            status_code=400,
            detail="An author of the paper cannot be assigned as its reviewer."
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

    return _build_paper_out(paper)


def unassign_reviewer(paper_id: str, reviewer_id: str) -> PaperOut:
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")
    if reviewer_id not in _reviewers:
        raise HTTPException(status_code=404, detail=f"Reviewer '{reviewer_id}' not found")

    paper = _papers[paper_id]
    if reviewer_id in paper["reviewer_ids"]:
        paper["reviewer_ids"].remove(reviewer_id)
        remove_reviewer_deadline(paper_id, reviewer_id)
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

    return _build_paper_out(paper)


def create_reviewer_request(paper_id: str, reviewer_id: str, req: ReviewerRequestCreate) -> PaperOut:
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")
    if reviewer_id not in _reviewers:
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

    return _build_paper_out(paper)


def get_reviewer_notifications(reviewer_id: str) -> list[UserNotification]:
    if reviewer_id not in _reviewers:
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


# ---------- Calendar ----------

def get_calendar_events(reviewer_id: str | None = None, user_name: str | None = None) -> list[CalendarEvent]:
    """Return events filtered by role.
    - reviewer_id=None  → host view: all paper_deadline + all review_deadline events
    - reviewer_id given → attendee view: paper_deadlines + only this reviewer's review_deadlines
    """
    def is_relevant_paper(paper_id: str | None) -> bool:
        if reviewer_id is None:
            return True
        if not paper_id:
            return False
        paper = _papers.get(paper_id)
        if not paper:
            return False
        is_reviewer = reviewer_id in paper.get("reviewer_ids", [])
        is_author = bool(user_name) and user_name in paper.get("authors", [])
        return is_reviewer or is_author

    results = []
    for ev in _calendar_events:
        if ev["type"] == "paper_deadline":
            if reviewer_id is None or is_relevant_paper(ev.get("paper_id")):
                results.append(ev)
        elif ev["type"] == "review_deadline":
            if reviewer_id is None:
                results.append(ev)
            elif is_relevant_paper(ev.get("paper_id")):
                results.append(ev)
        elif ev["type"] == "review_start":
            if reviewer_id is None:
                results.append(ev)
            elif is_relevant_paper(ev.get("paper_id")):
                results.append(ev)
        elif ev["type"] == "custom":
            if reviewer_id is None or ev.get("reviewer_id") == reviewer_id:
                results.append(ev)
        else:
            if reviewer_id is None:
                results.append(ev)
            elif ev.get("paper_id") is None:
                results.append(ev)

    # Ensure review start milestone events exist for current papers.
    for paper in _papers.values():
        review_started_at = paper.get("review_started_at")
        if not review_started_at:
            continue

        if reviewer_id is None:
            results.append({
                "id": f"review-start-{paper['id']}",
                "title": f"Review Started: {paper['title']}",
                "date": review_started_at,
                "type": "review_start",
                "color": "#0ea5e9",
                "paper_id": paper["id"],
                "reviewer_id": None,
                "description": f"Review process started for '{paper['title']}'.",
                "range_start": None,
            })
        else:
            is_reviewer = reviewer_id in paper.get("reviewer_ids", []) if reviewer_id else False
            is_author = bool(user_name) and user_name in paper.get("authors", [])
            if not (is_reviewer or is_author):
                continue
            results.append({
                "id": f"review-start-{paper['id']}-{reviewer_id}",
                "title": f"Review Started: {paper['title']}",
                "date": review_started_at,
                "type": "review_start",
                "color": "#0ea5e9",
                "paper_id": paper["id"],
                "reviewer_id": reviewer_id if is_reviewer else None,
                "description": f"Review process started for '{paper['title']}'.",
                "range_start": None,
            })

    return [CalendarEvent(**e) for e in results]


def create_calendar_event(req: CreateCalendarEventRequest) -> CalendarEvent:
    if req.type == "paper_deadline" and req.paper_id and req.date:
        if req.paper_id in _papers:
            _papers[req.paper_id]["deadline_date"] = req.date

    event = {
        "id": str(uuid.uuid4()),
        "title": req.title,
        "date": req.date,
        "type": req.type,
        "color": req.color,
        "paper_id": req.paper_id,
        "reviewer_id": req.reviewer_id,
        "description": req.description,
        "range_start": req.range_start,
    }
    _calendar_events.append(event)
    return CalendarEvent(**event)


def delete_calendar_event(event_id: str) -> dict:
    global _calendar_events
    original_len = len(_calendar_events)
    _calendar_events = [e for e in _calendar_events if e["id"] != event_id]
    if len(_calendar_events) == original_len:
        raise HTTPException(status_code=404, detail="Calendar event not found")
    return {"status": "deleted"}


def update_review_deadline(paper_id: str, reviewer_id: str, new_date: str):
    """Update or remove a reviewer's review_deadline event (called on reschedule accept)."""
    for ev in _calendar_events:
        if ev["type"] == "review_deadline" and ev.get("paper_id") == paper_id and ev.get("reviewer_id") == reviewer_id:
            ev["date"] = new_date
            return


def upsert_reviewer_deadline(paper_id: str, reviewer_id: str, deadline_date: str):
    """Create or update a reviewer deadline event for this paper-reviewer pair."""
    paper = _papers.get(paper_id)
    reviewer = _reviewers.get(reviewer_id)
    if not paper or not reviewer:
        return

    title = f"Review: {paper['title']}"
    description = f"{reviewer['name']} must complete review by this date."
    range_start = paper.get("reviewer_assignments", {}).get(reviewer_id) or paper.get("review_started_at") or _today_str()

    for ev in _calendar_events:
        if (
            ev["type"] == "review_deadline"
            and ev.get("paper_id") == paper_id
            and ev.get("reviewer_id") == reviewer_id
        ):
            ev["date"] = deadline_date
            ev["title"] = title
            ev["description"] = description
            ev["color"] = "#f97316"
            ev["range_start"] = range_start
            return

    _calendar_events.append({
        "id": str(uuid.uuid4()),
        "title": title,
        "date": deadline_date,
        "type": "review_deadline",
        "color": "#f97316",
        "paper_id": paper_id,
        "reviewer_id": reviewer_id,
        "description": description,
        "range_start": range_start,
    })


def upsert_paper_deadline_range(paper_id: str):
    """Ensure paper_deadline event has a review-window start date for host timeline visualization."""
    paper = _papers.get(paper_id)
    if not paper:
        return

    review_start = paper.get("review_started_at")
    if not review_start:
        return

    for ev in _calendar_events:
        if ev["type"] == "paper_deadline" and ev.get("paper_id") == paper_id:
            ev["range_start"] = review_start
            return


def remove_reviewer_deadline(paper_id: str, reviewer_id: str):
    """Remove a reviewer's review_deadline event (called on unassign / decline accept)."""
    global _calendar_events
    _calendar_events = [
        e for e in _calendar_events
        if not (e["type"] == "review_deadline" and e.get("paper_id") == paper_id and e.get("reviewer_id") == reviewer_id)
    ]


def remove_all_review_deadlines_for_paper(paper_id: str):
    """Remove all review deadline events for a paper when it leaves review flow."""
    global _calendar_events
    _calendar_events = [
        e for e in _calendar_events
        if not (e["type"] == "review_deadline" and e.get("paper_id") == paper_id)
    ]


def update_calendar_event_date(event_id: str, new_date: str) -> CalendarEvent:
    """Update the date of a calendar event."""
    for ev in _calendar_events:
        if ev["id"] == event_id:
            ev["date"] = new_date
            if ev.get("type") == "paper_deadline" and ev.get("paper_id") in _papers:
                _papers[ev["paper_id"]]["deadline_date"] = new_date
            return CalendarEvent(**ev)
    raise HTTPException(status_code=404, detail="Calendar event not found")
