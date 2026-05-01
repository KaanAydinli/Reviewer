import re
import uuid
from datetime import datetime, timedelta

_UUID_RE = re.compile(r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$', re.I)

def _is_uuid(s: str) -> bool:
    return bool(_UUID_RE.match(s))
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

_STATE_REPOSITORY_READY = True


def _today_str() -> str:
    return datetime.utcnow().strftime("%Y-%m-%d")
def _parse_date(date_str: str) -> datetime:
    try:
        return datetime.strptime(date_str, "%Y-%m-%d")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Date must be in YYYY-MM-DD format") from exc
def _display_name_for_user_id(user_id: str) -> str:
    # Try dynamic lookup first
    info = paper_repository.get_reviewer_info(user_id)
    if info:
        return info["name"]
    # Fallback to legacy hardcoded list for demo data
    if user_id in _reviewers:
        return _reviewers[user_id]["name"]
    return user_id

def _get_reviewer_info(user_id: str) -> dict | None:
    """Return dict with {id, name, avatar, email} for a reviewer."""
    # Try repository first
    info = paper_repository.get_reviewer_info(user_id)
    if info:
        return info
    # Fallback to hardcoded list
    return _reviewers.get(user_id)
def _author_names_from_ids(author_ids: list[str], fallback_names: list[str] | None = None) -> list[str]:
    if author_ids:
        fallback = list(fallback_names or [])
        names: list[str] = []
        for idx, uid in enumerate(author_ids):
            resolved = _display_name_for_user_id(uid)
            if resolved == uid and idx < len(fallback) and fallback[idx]:
                names.append(fallback[idx])
            else:
                names.append(resolved)
        return names
    return list(fallback_names or [])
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
        "status": "review_done",
        "overleaf_url": "https://www.overleaf.com",
        "abstract": "This paper presents a comprehensive study on transformer architectures and their applications in natural language understanding tasks.",
        "authors": ["Alex Chen", "Sarah Lee", "Michael Park"],
        "reviewer_ids": ["r1", "r2"],
        "reviewer_deadlines": {"r1": "2026-05-15", "r2": "2026-05-18"},
        "deadline_date": "2026-05-30",
        "round": 1,
        "past_round_reviewers": [],
    },
    "p2": {
        "id": "p2",
        "title": "Ethical Considerations in AI Decision Making Systems",
        "status": "in_review",
        "overleaf_url": "https://www.overleaf.com",
        "abstract": "We explore the ethical implications of autonomous decision-making systems powered by artificial intelligence.",
        "authors": ["Emma Wilson", "James Taylor"],
        "reviewer_ids": ["r3"],
        "review_started_at": "2026-05-22",
        "reviewer_assignments": {"r3": "2026-05-22"},
        "reviewer_deadlines": {"r3": "2026-06-01"},
        "deadline_date": "2026-06-15",
        "round": 1,
        "past_round_reviewers": [],
    },
    "p3": {
        "id": "p3",
        "title": "Federated Learning for Privacy-Preserving Medical Diagnosis",
        "status": "reviewer_assignment",
        "overleaf_url": "https://www.overleaf.com",
        "abstract": "A federated learning framework that enables collaborative model training without sharing sensitive patient data.",
        "authors": ["Lara Moon", "Michael Park", "Alex Chen"],
        "reviewer_ids": [],
        "deadline_date": "2026-07-01",
        "round": 1,
        "past_round_reviewers": [],
    },
    "p4": {
        "id": "p4",
        "title": "Causal Inference Methods in Observational Studies",
        "status": "in_review",
        "overleaf_url": "https://www.overleaf.com",
        "abstract": "Novel methods for causal inference from observational data, with applications in social science research.",
        "authors": ["Lara Moon", "Alex Chen"],
        "reviewer_ids": ["r3", "r4"],
        "declined_reviewer_ids": [],
        "review_started_at": "2026-06-04",
        "reviewer_assignments": {"r3": "2026-06-06", "r4": "2026-06-08"},
        "reviewer_deadlines": {"r3": "2026-06-20", "r4": "2026-06-22"},
        "deadline_date": "2026-06-28",
        "round": 1,
        "past_round_reviewers": [],
    },
}


def _lookup_user_id_by_display_name(display_name: str) -> str | None:
    return paper_repository.lookup_user_id(display_name)


def _migrate_seed_authors_to_author_ids() -> None:
    """Backfill author_ids for legacy in-memory papers that only had author names."""
    reviewer_name_to_id = {r["name"]: rid for rid, r in _reviewers.items()}

    for paper in _papers.values():
        if paper.get("author_ids"):
            continue

        author_ids: list[str] = []
        for author_name in paper.get("authors", []):
            uid = _lookup_user_id_by_display_name(author_name)
            if uid:
                author_ids.append(uid)
                continue

            legacy_reviewer_id = reviewer_name_to_id.get(author_name)
            if legacy_reviewer_id:
                author_ids.append(legacy_reviewer_id)

        # Keep names as source of truth fallback, only fill IDs when we can map.
        paper["author_ids"] = author_ids


_migrate_seed_authors_to_author_ids()


def _migrate_reviewer_ids_to_uuids() -> None:
    """Resolve any reviewer_id that is a display name (not a UUID) to the real user UUID.

    Legacy assignments sent the member's display name as reviewer_id. This migration
    queries the users table and replaces those name-based ids with real UUIDs so the
    attendee reviewer-filter in the frontend can match against getCurrentUser().id.
    """
    changed_papers: set[str] = set()

    for paper_id, paper in _papers.items():
        def _resolve(rid: str) -> str:
            if _is_uuid(rid):
                return rid
            # Try users table (display_name / email)
            real_id = paper_repository.lookup_user_id(rid)
            if real_id:
                return real_id
            # Try memberships table display_name (this is what legacy assignments stored)
            real_id = paper_repository.lookup_user_id_by_membership_name(rid)
            return real_id if real_id else rid

        # reviewer_ids list
        new_reviewer_ids = [_resolve(rid) for rid in paper.get("reviewer_ids", [])]
        if new_reviewer_ids != paper.get("reviewer_ids", []):
            paper["reviewer_ids"] = new_reviewer_ids
            changed_papers.add(paper_id)

        # declined_reviewer_ids list
        new_declined = [_resolve(rid) for rid in paper.get("declined_reviewer_ids", [])]
        if new_declined != paper.get("declined_reviewer_ids", []):
            paper["declined_reviewer_ids"] = new_declined
            changed_papers.add(paper_id)

        # past_round_reviewer_ids list
        new_past = [_resolve(rid) for rid in paper.get("past_round_reviewer_ids", [])]
        if new_past != paper.get("past_round_reviewer_ids", []):
            paper["past_round_reviewer_ids"] = new_past
            changed_papers.add(paper_id)

        # reviewer_assignments dict  { old_rid: date }
        old_assignments = paper.get("reviewer_assignments", {})
        new_assignments = {_resolve(rid): date for rid, date in old_assignments.items()}
        if new_assignments != old_assignments:
            paper["reviewer_assignments"] = new_assignments
            changed_papers.add(paper_id)

        # reviewer_completions dict  { old_rid: bool }
        old_completions = paper.get("reviewer_completions", {})
        new_completions = {_resolve(rid): val for rid, val in old_completions.items()}
        if new_completions != old_completions:
            paper["reviewer_completions"] = new_completions
            changed_papers.add(paper_id)

        # requests dict  { old_rid: request_obj }
        old_requests = paper.get("requests", {})
        new_requests = {_resolve(rid): req for rid, req in old_requests.items()}
        if new_requests != old_requests:
            paper["requests"] = new_requests
            changed_papers.add(paper_id)

    # Also fix calendar events reviewer_id
    changed_events: list[dict] = []
    for event in _calendar_events:
        rid = event.get("reviewer_id")
        if rid and not _is_uuid(rid):
            real_id = paper_repository.lookup_user_id(rid) or paper_repository.lookup_user_id_by_membership_name(rid)
            if real_id:
                event["reviewer_id"] = real_id
                changed_events.append(event)

    for paper_id in changed_papers:
        paper_repository.upsert_paper(_papers[paper_id])

    for event in changed_events:
        paper_repository.upsert_calendar_event(event)


def _persist_state_to_repository():
    """Best-effort sync of in-memory paper/calendar state to Supabase."""
    global _STATE_REPOSITORY_READY

    if not _STATE_REPOSITORY_READY:
        return

    papers_ok = paper_repository.replace_all_papers(list(_papers.values()))
    events_ok = paper_repository.replace_all_calendar_events(_calendar_events)
    _STATE_REPOSITORY_READY = bool(papers_ok and events_ok)


def _persist_paper(paper_id: str) -> None:
    """Upsert only the specified paper. Much cheaper than replace_all."""
    if not _STATE_REPOSITORY_READY:
        return
    paper = _papers.get(paper_id)
    if paper:
        paper_repository.upsert_paper(paper)


def _persist_calendar_events_for_paper(paper_id: str) -> None:
    """Upsert only the calendar events that belong to this paper."""
    if not _STATE_REPOSITORY_READY:
        return
    for event in _calendar_events:
        if event.get("paper_id") == paper_id:
            paper_repository.upsert_calendar_event(event)


def _load_state_from_repository():
    """Load state from Supabase if available; otherwise continue with local seed data."""
    global _STATE_REPOSITORY_READY
    global _papers
    global _calendar_events

    papers = paper_repository.list_papers()
    events = paper_repository.list_calendar_events()

    if papers is None or events is None:
        _STATE_REPOSITORY_READY = False
        return

    _STATE_REPOSITORY_READY = True

    if papers:
        _papers = {paper["id"]: paper for paper in papers if paper.get("id")}

    if events:
        _calendar_events = events

    # First run with empty DB: seed tables from in-memory demo data.
    if not papers and _papers:
        _persist_state_to_repository()
    elif not events and _calendar_events:
        _persist_state_to_repository()


def _migrate_add_round_field() -> None:
    """Backfill round=1 and past_round_reviewers=[] on legacy papers that lack these fields."""
    changed: set[str] = set()
    for paper_id, paper in _papers.items():
        if "round" not in paper:
            paper["round"] = 1
            changed.add(paper_id)
        if "past_round_reviewers" not in paper:
            paper["past_round_reviewers"] = []
            changed.add(paper_id)
        if "reviewer_deadlines" not in paper:
            paper["reviewer_deadlines"] = {}
            changed.add(paper_id)
        if "reviewer_assignment_by" not in paper:
            paper["reviewer_assignment_by"] = {}
            changed.add(paper_id)
        # Normalize old status values
        old_status = paper.get("status", "reviewer_assignment")
        from app.paper.paper_utils import _normalize_status
        new_status = _normalize_status(old_status)
        if new_status != old_status:
            paper["status"] = new_status
            changed.add(paper_id)
        
        # Ensure paper deadlines are on the calendar
        if paper.get("deadline_date"):
            from app.paper.paper_calendar_service import upsert_paper_deadline_event
            upsert_paper_deadline_event(paper_id)
    for paper_id in changed:
        paper_repository.upsert_paper(_papers[paper_id])


_load_state_from_repository()
_migrate_reviewer_ids_to_uuids()
_migrate_add_round_field()
