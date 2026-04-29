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

from app.paper.paper_store import _papers, _reviewers, _calendar_events, _persist_state_to_repository, _persist_paper, _persist_calendar_events_for_paper, _today_str, _parse_date

def _review_deadline_notify_at(deadline_date: str) -> datetime:
    # Deadlines are day-based (YYYY-MM-DD). Consider the due point end-of-day,
    # then send overdue notification one hour later.
    due = datetime.strptime(deadline_date, "%Y-%m-%d").replace(hour=23, minute=59, second=59)
    return due + timedelta(hours=1)


def _has_notification(user_id: str, notification_type: str, message: str) -> bool:
    existing = get_user_notifications(user_id)
    return any(
        n.get("type") == notification_type and n.get("message") == message
        for n in existing
    )


def emit_review_deadline_reminders_for_user(user_id: str):
    """Create missing reminder notifications for reviews due tomorrow (D-1)."""
    tomorrow = (datetime.utcnow() + timedelta(days=1)).strftime("%Y-%m-%d")

    for ev in _calendar_events:
        if ev.get("type") != "review_deadline":
            continue
        if ev.get("reviewer_id") != user_id:
            continue

        paper_id = ev.get("paper_id")
        deadline_date = ev.get("date")
        if not paper_id or not deadline_date:
            continue
        if deadline_date != tomorrow:
            continue

        paper = _papers.get(paper_id)
        if not paper:
            continue

        if user_id not in paper.get("reviewer_ids", []):
            continue

        completions = paper.get("reviewer_completions", {})
        if completions.get(user_id, False):
            continue

        message = (
            f"Reminder: Your review deadline for '{paper['title']}' is tomorrow ({deadline_date})."
        )
        if _has_notification(user_id, "deadline", message):
            continue

        create_notification_with_optional_email(
            user_id=user_id,
            type="deadline",
            message=message,
            send_mail=True,
            subject="Review Deadline Reminder (D-1)",
        )


def emit_overdue_notifications_for_user(user_id: str):
    """Create missing overdue notifications for review deadlines older than 1 hour."""
    now = datetime.utcnow()

    for ev in _calendar_events:
        if ev.get("type") != "review_deadline":
            continue
        if ev.get("reviewer_id") != user_id:
            continue

        paper_id = ev.get("paper_id")
        deadline_date = ev.get("date")
        if not paper_id or not deadline_date:
            continue

        paper = _papers.get(paper_id)
        if not paper:
            continue

        # Skip if reviewer is no longer assigned.
        if user_id not in paper.get("reviewer_ids", []):
            continue

        # Skip if this reviewer already completed the review.
        completions = paper.get("reviewer_completions", {})
        if completions.get(user_id, False):
            continue

        try:
            notify_at = _review_deadline_notify_at(deadline_date)
        except ValueError:
            continue

        if now < notify_at:
            continue

        message = (
            f"Your review time is over for '{paper['title']}'. "
            f"Deadline passed on {deadline_date}."
        )
        if _has_notification(user_id, "overdue", message):
            continue

        create_notification_with_optional_email(
            user_id=user_id,
            type="overdue",
            message=message,
            send_mail=True,
            subject="Review Overdue Notice",
        )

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
        raise HTTPException(
            status_code=400,
            detail="Paper deadline must be set before assigning reviewers or setting response deadlines."
        )
    if _parse_date(candidate_date) > _parse_date(paper_deadline):
        raise HTTPException(
            status_code=400,
            detail=f"Deadline ({candidate_date}) cannot be later than paper deadline ({paper_deadline}).",
        )

def _validate_deadline_after_response(paper_id: str, candidate_date: str):
    paper = _papers.get(paper_id)
    if not paper:
        return
    response_deadline = paper.get("response_deadline")
    if not response_deadline:
        # If no response deadline is set, we still allow assigning reviewers,
        # but modern workflow usually requires response deadline first.
        return
    
    if _parse_date(candidate_date) <= _parse_date(response_deadline):
        raise HTTPException(
            status_code=400,
            detail=f"Reviewer deadline ({candidate_date}) must be strictly after the invitation response deadline ({response_deadline}).",
        )


def _validate_deadline_not_before_today(candidate_date: str):
    if _parse_date(candidate_date) < _parse_date(_today_str()):
        raise HTTPException(
            status_code=400,
            detail="Reviewer deadline cannot be earlier than today.",
        )
def get_calendar_events(
    reviewer_id: str | None = None,
    user_name: str | None = None,
    lab_id: str | None = None,
) -> list[CalendarEvent]:
    """Return events filtered by role.
    - reviewer_id=None  → host view: all paper_deadline + all review_deadline events
    - reviewer_id given → attendee view: paper_deadlines + only this reviewer's review_deadlines
    """
    def is_relevant_paper(paper_id: str | None) -> bool:
        if lab_id is not None:
            if not paper_id:
                return False
            paper_for_lab = _papers.get(paper_id)
            if not paper_for_lab or paper_for_lab.get("lab_id") != lab_id:
                return False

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
        ev_paper_id = ev.get("paper_id")
        if lab_id is not None:
            if ev_paper_id:
                ev_paper = _papers.get(ev_paper_id)
                if not ev_paper or ev_paper.get("lab_id") != lab_id:
                    continue
            else:
                # Paperless shared events are global demo data; hide them in lab-scoped view.
                continue

        if ev["type"] == "paper_deadline":
            if reviewer_id is None or is_relevant_paper(ev.get("paper_id")):
                results.append(ev)
        elif ev["type"] == "review_deadline":
            if reviewer_id is None:
                results.append(ev)
            elif ev.get("reviewer_id") == reviewer_id and is_relevant_paper(ev.get("paper_id")):
                results.append(ev)
        elif ev["type"] == "response_deadline":
            # Visible to both host and all assigned reviewers on that paper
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
        if lab_id is not None and paper.get("lab_id") != lab_id:
            continue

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
    paper_repository.upsert_calendar_event(event)
    if req.paper_id and req.paper_id in _papers:
        _persist_paper(req.paper_id)
    return CalendarEvent(**event)


def delete_calendar_event(event_id: str) -> dict:
    global _calendar_events
    original_len = len(_calendar_events)
    _calendar_events = [e for e in _calendar_events if e["id"] != event_id]
    if len(_calendar_events) == original_len:
        raise HTTPException(status_code=404, detail="Calendar event not found")
    _persist_state_to_repository()
    return {"status": "deleted"}


def update_review_deadline(paper_id: str, reviewer_id: str, new_date: str):
    """Update or remove a reviewer's review_deadline event (called on reschedule accept)."""
    for ev in _calendar_events:
        if ev["type"] == "review_deadline" and ev.get("paper_id") == paper_id and ev.get("reviewer_id") == reviewer_id:
            ev["date"] = new_date
            paper_repository.upsert_calendar_event(ev)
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
            paper_repository.upsert_calendar_event(ev)
            return

    new_event = {
        "id": str(uuid.uuid4()),
        "title": title,
        "date": deadline_date,
        "type": "review_deadline",
        "color": "#f97316",
        "paper_id": paper_id,
        "reviewer_id": reviewer_id,
        "description": description,
        "range_start": range_start,
    }
    _calendar_events.append(new_event)
    paper_repository.upsert_calendar_event(new_event)


def upsert_paper_deadline_event(paper_id: str):
    """Ensure a paper_deadline event exists for the paper's deadline_date."""
    paper = _papers.get(paper_id)
    if not paper or not paper.get("deadline_date"):
        return

    deadline_date = paper["deadline_date"]
    
    # Check if event exists
    existing = next((ev for ev in _calendar_events 
                     if ev["type"] == "paper_deadline" and ev.get("paper_id") == paper_id), None)
    
    review_start = paper.get("review_started_at")

    if existing:
        existing["date"] = deadline_date
        if review_start:
            existing["range_start"] = review_start
        paper_repository.upsert_calendar_event(existing)
    else:
        new_event = {
            "id": str(uuid.uuid4()),
            "title": f"Deadline: {paper['title']}",
            "date": deadline_date,
            "type": "paper_deadline",
            "color": "#ef4444",
            "paper_id": paper_id,
            "reviewer_id": None,
            "description": f"Final submission deadline for '{paper['title']}'.",
            "range_start": review_start,
        }
        _calendar_events.append(new_event)
        paper_repository.upsert_calendar_event(new_event)

def upsert_paper_deadline_range(paper_id: str):
    """Alias for backward compatibility, now ensures full event presence."""
    upsert_paper_deadline_event(paper_id)


def remove_reviewer_deadline(paper_id: str, reviewer_id: str):
    """Remove a reviewer's review_deadline event (called on unassign / decline accept)."""
    global _calendar_events
    # Find the event id before removing from memory
    to_delete_id = next(
        (e["id"] for e in _calendar_events
         if e["type"] == "review_deadline" and e.get("paper_id") == paper_id and e.get("reviewer_id") == reviewer_id),
        None,
    )
    _calendar_events = [
        e for e in _calendar_events
        if not (e["type"] == "review_deadline" and e.get("paper_id") == paper_id and e.get("reviewer_id") == reviewer_id)
    ]
    if to_delete_id:
        paper_repository.delete_calendar_event(to_delete_id)


def remove_all_review_deadlines_for_paper(paper_id: str):
    """Remove all review deadline events for a paper when it leaves review flow."""
    global _calendar_events
    _calendar_events = [
        e for e in _calendar_events
        if not (e["type"] == "review_deadline" and e.get("paper_id") == paper_id)
    ]
    _persist_calendar_events_for_paper(paper_id)


def remove_paper_deadline_event(paper_id: str):
    """Remove the paper deadline event for a paper (used when starting a new round)."""
    global _calendar_events
    to_delete = [
        e["id"] for e in _calendar_events
        if e.get("type") == "paper_deadline" and e.get("paper_id") == paper_id
    ]
    _calendar_events = [
        e for e in _calendar_events
        if not (e.get("type") == "paper_deadline" and e.get("paper_id") == paper_id)
    ]
    for eid in to_delete:
        paper_repository.delete_calendar_event(eid)


def upsert_response_deadline(paper_id: str, response_deadline: str):
    """Create or update the shared response deadline event for all reviewers on a paper."""
    paper = _papers.get(paper_id)
    if not paper:
        return

    title = f"Invitation Response: {paper['title']}"
    description = "All reviewers must respond to their assignment by this date."
    # Use today or assignment date as start of the invitation window
    range_start = paper.get("response_deadline_set_at") or _today_str()

    for ev in _calendar_events:
        if ev.get("type") == "response_deadline" and ev.get("paper_id") == paper_id:
            ev["date"] = response_deadline
            ev["title"] = title
            ev["description"] = description
            ev["range_start"] = range_start
            paper_repository.upsert_calendar_event(ev)
            return

    new_event = {
        "id": str(uuid.uuid4()),
        "title": title,
        "date": response_deadline,
        "type": "response_deadline",
        "color": "#8b5cf6",
        "paper_id": paper_id,
        "reviewer_id": None,
        "description": description,
        "range_start": range_start,
    }
    _calendar_events.append(new_event)
    paper_repository.upsert_calendar_event(new_event)


def remove_response_deadline(paper_id: str):
    """Remove the response deadline event for a paper (called on new round start)."""
    global _calendar_events
    to_delete = [
        e["id"] for e in _calendar_events
        if e.get("type") == "response_deadline" and e.get("paper_id") == paper_id
    ]
    _calendar_events = [
        e for e in _calendar_events
        if not (e.get("type") == "response_deadline" and e.get("paper_id") == paper_id)
    ]
    for eid in to_delete:
        paper_repository.delete_calendar_event(eid)


def update_calendar_event_date(event_id: str, new_date: str) -> CalendarEvent:
    """Update the date of a calendar event."""
    for ev in _calendar_events:
        if ev["id"] == event_id:
            ev["date"] = new_date
            if ev.get("type") == "paper_deadline" and ev.get("paper_id") in _papers:
                _papers[ev["paper_id"]]["deadline_date"] = new_date
                _persist_paper(ev["paper_id"])
            paper_repository.upsert_calendar_event(ev)
            return CalendarEvent(**ev)
    raise HTTPException(status_code=404, detail="Calendar event not found")
