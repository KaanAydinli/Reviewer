import uuid
from app.paper.paper_models import (
    ReviewerInfo, PaperOut, ReviewerStats, CreatePaperRequest,
    UpdatePaperStatusRequest, ReviewerRequestCreate, ReviewerRequestOut,
    AuthorSubmissionRequestOut,
    UserNotification, CalendarEvent, CreateCalendarEventRequest,
    PaperPipelineStep, PaperPipelineState, UpdatePaperPipelineRequest,
    MarkPipelineStepRequest, PaperPipelineBranch,
    CreateVenueBranchRequest, UpdatePipelineBranchRequest,
    ClosePipelineBranchRequest, SwitchPipelineBranchRequest,
    ReviewerCompletionRequest,
)
from fastapi import HTTPException
from datetime import datetime, timedelta
from app.lab.lab_service import get_user_role
from app.database import get_db_connection
from app.notifications.service import create_notification, get_user_notifications
from app.db import paper_repository


_STATE_REPOSITORY_READY = True


def _today_str() -> str:
    return datetime.utcnow().strftime("%Y-%m-%d")


def _review_deadline_notify_at(deadline_date: str) -> datetime:
    # Deadlines are day-based (YYYY-MM-DD). Consider the due point end-of-day,
    # then send overdue notification one hour later.
    due = datetime.strptime(deadline_date, "%Y-%m-%d").replace(hour=23, minute=59, second=59)
    return due + timedelta(hours=1)


def _has_overdue_notification(user_id: str, message: str) -> bool:
    existing = get_user_notifications(user_id)
    return any(n.get("type") == "overdue" and n.get("message") == message for n in existing)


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
        if _has_overdue_notification(user_id, message):
            continue

        create_notification(user_id, "overdue", message)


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


def _default_pipeline_steps() -> list[dict]:
    return [
        {
            "id": "draft",
            "label": "Draft",
            "kind": "base",
            "enabled": True,
            "allow_reorder": False,
            "allow_skip": False,
            "requires_confirmation_on_repeat": False,
        },
        {
            "id": "waiting",
            "label": "Waiting Review",
            "kind": "base",
            "enabled": True,
            "allow_reorder": False,
            "allow_skip": False,
            "requires_confirmation_on_repeat": False,
        },
        {
            "id": "reference_format_check",
            "label": "Reference & Format Checker",
            "kind": "custom",
            "enabled": True,
            "allow_reorder": True,
            "allow_skip": True,
            "requires_confirmation_on_repeat": True,
        },
        {
            "id": "ai_review",
            "label": "AI Review",
            "kind": "custom",
            "enabled": True,
            "allow_reorder": True,
            "allow_skip": True,
            "requires_confirmation_on_repeat": True,
        },
        {
            "id": "reviewing",
            "label": "Reviewer Review",
            "kind": "base",
            "enabled": True,
            "allow_reorder": False,
            "allow_skip": False,
            "requires_confirmation_on_repeat": False,
        },
        {
            "id": "review_done",
            "label": "Review Done",
            "kind": "base",
            "enabled": True,
            "allow_reorder": False,
            "allow_skip": False,
            "requires_confirmation_on_repeat": False,
        },
        {
            "id": "paper_submitted",
            "label": "Paper Submitted",
            "kind": "custom",
            "enabled": True,
            "allow_reorder": True,
            "allow_skip": True,
            "requires_confirmation_on_repeat": True,
        },
        {
            "id": "published",
            "label": "Published",
            "kind": "base",
            "enabled": True,
            "allow_reorder": False,
            "allow_skip": False,
            "requires_confirmation_on_repeat": False,
        },
    ]


_BASE_STATUS_STEP_IDS = ["draft", "waiting", "reviewing", "review_done", "published"]
_OPTIONAL_IF_DONE_ON_ANY_BRANCH = {"reviewing", "review_done"}


def _status_to_step_id(status: str) -> str:
    if status in _BASE_STATUS_STEP_IDS:
        return status
    return "draft"


def _step_id_to_status(step_id: str) -> str | None:
    if step_id in _BASE_STATUS_STEP_IDS:
        return step_id
    return None


def _next_enabled_step_id(steps: list[dict], current_step_id: str) -> str:
    ids = [s["id"] for s in steps]
    if current_step_id not in ids:
        return current_step_id
    idx = ids.index(current_step_id)
    for step in steps[idx + 1 :]:
        if step.get("enabled", True):
            return step["id"]
    return current_step_id


def _default_branch_name(venue: str, branch_index: int) -> str:
    venue_label = venue.strip() or "Venue"
    return f"{venue_label} #{branch_index}"


def _build_pipeline_branch(
    *,
    venue: str,
    branch_index: int,
    based_on_branch_id: str | None = None,
    deadline_date: str | None = None,
    branch_name: str | None = None,
) -> dict:
    steps = _default_pipeline_steps()
    return {
        "id": str(uuid.uuid4())[:8],
        "name": branch_name or _default_branch_name(venue, branch_index),
        "venue": venue,
        "deadline_date": deadline_date,
        "based_on_branch_id": based_on_branch_id,
        "steps": steps,
        "current_step_id": "draft",
        "completed_step_ids": [],
        "closed": False,
    }


def _find_branch(pipeline: dict, branch_id: str) -> dict | None:
    for branch in pipeline.get("branches", []):
        if branch.get("id") == branch_id:
            return branch
    return None


def _branch_name_in_use(pipeline: dict, name: str, exclude_branch_id: str | None = None) -> bool:
    candidate = name.strip().lower()
    if not candidate:
        return False
    for branch in pipeline.get("branches", []):
        if exclude_branch_id and branch.get("id") == exclude_branch_id:
            continue
        existing = str(branch.get("name", "")).strip().lower()
        if existing == candidate:
            return True
    return False


def _active_branch(pipeline: dict) -> dict:
    active_id = pipeline.get("active_branch_id")
    branch = _find_branch(pipeline, active_id) if active_id else None
    if branch:
        return branch
    branches = pipeline.get("branches", [])
    if not branches:
        seed = _build_pipeline_branch(venue="Default Venue", branch_index=1)
        pipeline["branches"] = [seed]
        pipeline["active_branch_id"] = seed["id"]
        return seed
    pipeline["active_branch_id"] = branches[0]["id"]
    return branches[0]


def _project_active_branch_to_pipeline(pipeline: dict):
    branch = _active_branch(pipeline)
    pipeline["steps"] = branch.get("steps", [])
    pipeline["current_step_id"] = branch.get("current_step_id", "draft")
    pipeline["completed_step_ids"] = branch.get("completed_step_ids", [])


def _normalize_step_labels(steps: list[dict]):
    for step in steps:
        if step.get("id") == "reviewing":
            step["label"] = "Reviewer Review"


def _ensure_pipeline(paper: dict):
    # Legacy pipeline migration: single-step flow -> one default branch.
    if "pipeline" not in paper:
        seed = _build_pipeline_branch(venue="Default Venue", branch_index=1)
        paper["pipeline"] = {
            "active_branch_id": seed["id"],
            "branches": [seed],
            "steps": seed["steps"],
            "current_step_id": "draft",
            "completed_step_ids": [],
            "loop_count": 0,
            "pending_confirmation_message": None,
        }

    pipeline = paper["pipeline"]
    pipeline.setdefault("loop_count", 0)
    pipeline.setdefault("pending_confirmation_message", None)

    # One-time migrate old shape with no branches.
    if "branches" not in pipeline or not pipeline["branches"]:
        legacy_steps = pipeline.get("steps", _default_pipeline_steps())
        seed = _build_pipeline_branch(venue="Default Venue", branch_index=1)
        seed["steps"] = legacy_steps
        seed["current_step_id"] = pipeline.get("current_step_id", "draft")
        seed["completed_step_ids"] = pipeline.get("completed_step_ids", [])
        pipeline["branches"] = [seed]
        pipeline["active_branch_id"] = seed["id"]

    if "active_branch_id" not in pipeline:
        pipeline["active_branch_id"] = pipeline["branches"][0]["id"]

    for idx, branch in enumerate(pipeline["branches"], start=1):
        branch.setdefault("name", _default_branch_name(branch.get("venue", "Default Venue"), idx))
        branch.setdefault("venue", "Default Venue")
        branch.setdefault("deadline_date", None)
        branch.setdefault("based_on_branch_id", None)
        branch.setdefault("steps", _default_pipeline_steps())
        _normalize_step_labels(branch["steps"])
        branch.setdefault("current_step_id", _status_to_step_id(paper.get("status", "draft")))
        branch.setdefault("completed_step_ids", [])
        branch.setdefault("closed", False)

    _project_active_branch_to_pipeline(pipeline)


def _sync_active_branch_from_status(paper: dict, prev_status: str | None = None):
    _ensure_pipeline(paper)
    pipeline = paper["pipeline"]
    branch = _active_branch(pipeline)
    steps = branch["steps"]

    current_step_id = _status_to_step_id(paper.get("status", "draft"))
    branch["current_step_id"] = current_step_id

    step_ids = [s["id"] for s in steps]
    if current_step_id in step_ids:
        idx = step_ids.index(current_step_id)
        branch["completed_step_ids"] = [s["id"] for s in steps[:idx] if s.get("enabled", True)]

    if prev_status and prev_status != "draft" and paper.get("status") == "draft":
        pipeline["loop_count"] = int(pipeline.get("loop_count", 0)) + 1
        branch["completed_step_ids"] = []

    pipeline["pending_confirmation_message"] = None
    _project_active_branch_to_pipeline(pipeline)


def _global_completed_step_ids(pipeline: dict) -> set[str]:
    done: set[str] = set()
    for branch in pipeline.get("branches", []):
        done.update(branch.get("completed_step_ids", []))
    return done


def _can_publish_from_branch(pipeline: dict, branch: dict) -> tuple[bool, list[str]]:
    completed_here = set(branch.get("completed_step_ids", []))
    completed_any = _global_completed_step_ids(pipeline)

    required_per_branch = {"draft", "waiting", "reference_format_check", "ai_review", "paper_submitted"}
    missing = [sid for sid in sorted(required_per_branch) if sid not in completed_here]

    for step_id in sorted(_OPTIONAL_IF_DONE_ON_ANY_BRANCH):
        if step_id not in completed_any:
            missing.append(step_id)

    return (len(missing) == 0, missing)


def _reviewer_by_email(email: str | None) -> dict | None:
    if not email:
        return None
    lowered = email.lower()
    for reviewer in _reviewers.values():
        if reviewer.get("email", "").lower() == lowered:
            return reviewer
    return None


def _display_name_for_user_id(user_id: str) -> str:
    conn = get_db_connection()
    try:
        row = conn.execute(
            "SELECT display_name, email FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()
        if row:
            if row["display_name"]:
                return row["display_name"]
            return row["email"]
    finally:
        conn.close()
    return user_id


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


def _notify_users(user_ids: list[str], notification_type: str, message: str):
    """Best-effort fan-out notification; skips invalid/empty user ids."""
    for user_id in user_ids:
        if not user_id:
            continue
        try:
            create_notification(user_id, notification_type, message)
        except Exception:
            # Notification should not block core paper workflow.
            continue


def _actor_roles_for_paper(paper: dict, actor_user_id: str, actor_email: str | None) -> set[str]:
    roles: set[str] = set()
    try:
        if get_user_role(actor_user_id) == "host":
            roles.add("host")
    except HTTPException:
        # If user is not associated with lab data, they are not host here.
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


def _lookup_user_id_by_display_name(display_name: str) -> str | None:
    conn = get_db_connection()
    try:
        row = conn.execute(
            "SELECT id FROM users WHERE display_name = ? OR email = ?",
            (display_name, display_name),
        ).fetchone()
        if row:
            return row["id"]
    finally:
        conn.close()
    return None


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


def _persist_state_to_repository():
    """Best-effort sync of in-memory paper/calendar state to Supabase."""
    global _STATE_REPOSITORY_READY

    if not _STATE_REPOSITORY_READY:
        return

    papers_ok = paper_repository.replace_all_papers(list(_papers.values()))
    events_ok = paper_repository.replace_all_calendar_events(_calendar_events)
    _STATE_REPOSITORY_READY = bool(papers_ok and events_ok)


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


_load_state_from_repository()


# ---------- Helper ----------

def _build_paper_out(paper: dict) -> PaperOut:
    _ensure_pipeline(paper)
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
        pipeline=PaperPipelineState(
            active_branch_id=paper["pipeline"].get("active_branch_id", ""),
            branches=[
                PaperPipelineBranch(
                    id=b["id"],
                    name=b.get("name", b["id"]),
                    venue=b.get("venue", "Default Venue"),
                    deadline_date=b.get("deadline_date"),
                    based_on_branch_id=b.get("based_on_branch_id"),
                    steps=[PaperPipelineStep(**s) for s in b.get("steps", [])],
                    current_step_id=b.get("current_step_id", "draft"),
                    completed_step_ids=b.get("completed_step_ids", []),
                    closed=b.get("closed", False),
                )
                for b in paper["pipeline"].get("branches", [])
            ],
            steps=[PaperPipelineStep(**s) for s in paper["pipeline"].get("steps", [])],
            current_step_id=paper["pipeline"].get("current_step_id", "draft"),
            completed_step_ids=paper["pipeline"].get("completed_step_ids", []),
            loop_count=paper["pipeline"].get("loop_count", 0),
            pending_confirmation_message=paper["pipeline"].get("pending_confirmation_message"),
        ),
    )


# ---------- Service functions ----------

def get_all_papers(exclude_drafts: bool = False) -> list[PaperOut]:
    """Return all papers. If exclude_drafts=True, draft papers are hidden (host view)."""
    return [
        _build_paper_out(p)
        for p in _papers.values()
        if not (exclude_drafts and p["status"] == "draft")
    ]


def normalize_all_paper_pipelines() -> dict:
    """Normalize all in-memory papers to the current branch-aware pipeline shape."""
    count = 0
    for paper in _papers.values():
        _ensure_pipeline(paper)
        _project_active_branch_to_pipeline(paper["pipeline"])
        count += 1
    _persist_state_to_repository()
    return {
        "status": "ok",
        "normalized_paper_count": count,
    }


def create_paper(req: CreatePaperRequest, actor_user_id: str) -> PaperOut:
    """Create a new draft paper."""
    paper_id = str(uuid.uuid4())[:8]
    requested_author_ids = list(req.author_ids) if req.author_ids else []
    author_ids = [*requested_author_ids]
    if actor_user_id not in author_ids:
        author_ids.append(actor_user_id)
    primary_branch = _build_pipeline_branch(venue="Default Venue", branch_index=1, branch_name="main")
    paper = {
        "id": paper_id,
        "title": req.title,
        "status": "draft",
        "overleaf_url": req.overleaf_url,
        "abstract": req.abstract,
        "author_ids": author_ids,
        "authors": _author_names_from_ids(author_ids, req.authors),
        "reviewer_ids": [],
        "deadline_date": None,
        "pipeline": {
            "active_branch_id": primary_branch["id"],
            "branches": [primary_branch],
            "steps": primary_branch["steps"],
            "current_step_id": primary_branch["current_step_id"],
            "completed_step_ids": primary_branch["completed_step_ids"],
            "loop_count": 0,
            "pending_confirmation_message": None,
        },
    }
    _papers[paper_id] = paper
    _persist_state_to_repository()
    return _build_paper_out(paper)


def get_paper(paper_id: str) -> PaperOut:
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")
    return _build_paper_out(_papers[paper_id])


def get_paper_pipeline(paper_id: str) -> PaperPipelineState:
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")
    paper = _papers[paper_id]
    _ensure_pipeline(paper)
    pipeline = paper["pipeline"]
    _project_active_branch_to_pipeline(pipeline)
    return PaperPipelineState(
        active_branch_id=pipeline.get("active_branch_id", ""),
        branches=[
            PaperPipelineBranch(
                id=b["id"],
                name=b.get("name", b["id"]),
                venue=b.get("venue", "Default Venue"),
                deadline_date=b.get("deadline_date"),
                based_on_branch_id=b.get("based_on_branch_id"),
                steps=[PaperPipelineStep(**s) for s in b.get("steps", [])],
                current_step_id=b.get("current_step_id", "draft"),
                completed_step_ids=b.get("completed_step_ids", []),
                closed=b.get("closed", False),
            )
            for b in pipeline.get("branches", [])
        ],
        steps=[PaperPipelineStep(**s) for s in pipeline.get("steps", [])],
        current_step_id=pipeline.get("current_step_id", "draft"),
        completed_step_ids=pipeline.get("completed_step_ids", []),
        loop_count=pipeline.get("loop_count", 0),
        pending_confirmation_message=pipeline.get("pending_confirmation_message"),
    )


def create_venue_branch(
    paper_id: str,
    req: CreateVenueBranchRequest,
    actor_user_id: str,
    actor_email: str | None,
) -> PaperOut:
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")

    paper = _papers[paper_id]
    _require_paper_role(paper, actor_user_id, actor_email, {"host", "author"})
    _ensure_pipeline(paper)
    pipeline = paper["pipeline"]
    base_branch = _active_branch(pipeline)

    requested_name = (req.branch_name or "").strip()
    if requested_name and _branch_name_in_use(pipeline, requested_name):
        raise HTTPException(status_code=400, detail=f"A branch named '{requested_name}' already exists.")

    next_index = len(pipeline.get("branches", [])) + 1
    new_branch = _build_pipeline_branch(
        venue=req.venue,
        deadline_date=req.deadline_date,
        based_on_branch_id=base_branch.get("id"),
        branch_index=next_index,
        branch_name=req.branch_name,
    )

    # New branch should continue from the active/default branch state,
    # not restart from draft. Authors can still reorder/adjust manually later.
    inherited_steps = [dict(s) for s in base_branch.get("steps", _default_pipeline_steps())]
    new_branch["steps"] = inherited_steps

    inherited_completed = set(base_branch.get("completed_step_ids", []))
    ordered_ids = [s["id"] for s in inherited_steps]
    inherited_current = base_branch.get("current_step_id", "draft")

    # If the source branch already reached submit/publish, a new venue branch should
    # continue from Review Done so the team can re-submit without restarting from draft.
    if inherited_current in {"paper_submitted", "published"} and "review_done" in ordered_ids:
        review_done_idx = ordered_ids.index("review_done")
        new_branch["completed_step_ids"] = ordered_ids[:review_done_idx]
        new_branch["current_step_id"] = "review_done"
    else:
        new_branch["completed_step_ids"] = [sid for sid in ordered_ids if sid in inherited_completed]
        new_branch["current_step_id"] = inherited_current if inherited_current in ordered_ids else "draft"

    pipeline["branches"].append(new_branch)
    pipeline["active_branch_id"] = new_branch["id"]
    pipeline["pending_confirmation_message"] = None
    _project_active_branch_to_pipeline(pipeline)
    _persist_state_to_repository()

    return _build_paper_out(paper)


def switch_pipeline_branch(
    paper_id: str,
    req: SwitchPipelineBranchRequest,
    actor_user_id: str,
    actor_email: str | None,
) -> PaperOut:
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")

    paper = _papers[paper_id]
    _require_paper_role(paper, actor_user_id, actor_email, {"host", "author"})
    _ensure_pipeline(paper)
    pipeline = paper["pipeline"]

    branch = _find_branch(pipeline, req.branch_id)
    if not branch:
        raise HTTPException(status_code=404, detail="Pipeline branch not found")

    pipeline["active_branch_id"] = branch["id"]
    pipeline["pending_confirmation_message"] = None
    _project_active_branch_to_pipeline(pipeline)

    mapped_status = _step_id_to_status(pipeline.get("current_step_id", ""))
    if mapped_status:
        paper["status"] = mapped_status
    _persist_state_to_repository()

    return _build_paper_out(paper)


def update_pipeline_branch(
    paper_id: str,
    branch_id: str,
    req: UpdatePipelineBranchRequest,
    actor_user_id: str,
    actor_email: str | None,
) -> PaperOut:
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")

    paper = _papers[paper_id]
    _require_paper_role(paper, actor_user_id, actor_email, {"host", "author"})
    _ensure_pipeline(paper)
    pipeline = paper["pipeline"]
    branch = _find_branch(pipeline, branch_id)
    if not branch:
        raise HTTPException(status_code=404, detail="Pipeline branch not found")
    if branch.get("closed"):
        raise HTTPException(status_code=400, detail="Closed branches cannot be renamed")

    next_name = req.branch_name.strip()
    if next_name and _branch_name_in_use(pipeline, next_name, exclude_branch_id=branch_id):
        raise HTTPException(status_code=400, detail=f"A branch named '{next_name}' already exists.")

    branch["name"] = next_name or branch["name"]
    _project_active_branch_to_pipeline(pipeline)
    _persist_state_to_repository()
    return _build_paper_out(paper)


def close_pipeline_branch(
    paper_id: str,
    branch_id: str,
    req: ClosePipelineBranchRequest,
    actor_user_id: str,
    actor_email: str | None,
) -> PaperOut:
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")

    paper = _papers[paper_id]
    _require_paper_role(paper, actor_user_id, actor_email, {"host", "author"})
    if not req.confirm:
        raise HTTPException(status_code=400, detail="Branch close must be confirmed")

    _ensure_pipeline(paper)
    pipeline = paper["pipeline"]
    branch = _find_branch(pipeline, branch_id)
    if not branch:
        raise HTTPException(status_code=404, detail="Pipeline branch not found")

    branch["closed"] = True

    if pipeline.get("active_branch_id") == branch_id:
        open_branch = next((b for b in pipeline.get("branches", []) if not b.get("closed")), None)
        if open_branch:
            pipeline["active_branch_id"] = open_branch["id"]

    _project_active_branch_to_pipeline(pipeline)
    mapped_status = _step_id_to_status(pipeline.get("current_step_id", ""))
    if mapped_status:
        paper["status"] = mapped_status
    _persist_state_to_repository()

    return _build_paper_out(paper)


def update_paper_pipeline(
    paper_id: str,
    req: UpdatePaperPipelineRequest,
    actor_user_id: str,
    actor_email: str | None,
) -> PaperPipelineState:
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")

    paper = _papers[paper_id]
    _require_paper_role(paper, actor_user_id, actor_email, {"host", "author"})
    _ensure_pipeline(paper)
    pipeline = paper["pipeline"]
    branch = _find_branch(pipeline, req.branch_id) if req.branch_id else _active_branch(pipeline)
    if not branch:
        raise HTTPException(status_code=404, detail="Pipeline branch not found")
    if branch.get("closed"):
        raise HTTPException(status_code=400, detail="Closed branches cannot be edited")

    steps = branch["steps"]

    current_ids = [s["id"] for s in steps]
    new_ids = req.step_order

    if sorted(current_ids) != sorted(new_ids):
        raise HTTPException(
            status_code=400,
            detail="step_order must include every existing step exactly once.",
        )

    base_indices_before = {sid: i for i, sid in enumerate(current_ids) if sid in _BASE_STATUS_STEP_IDS}
    base_indices_after = {sid: i for i, sid in enumerate(new_ids) if sid in _BASE_STATUS_STEP_IDS}
    if sorted(base_indices_before, key=base_indices_before.get) != sorted(base_indices_after, key=base_indices_after.get):
        raise HTTPException(
            status_code=400,
            detail="Base steps cannot change order.",
        )

    step_by_id = {s["id"]: s for s in steps}
    branch["steps"] = [step_by_id[sid] for sid in new_ids]
    pipeline["pending_confirmation_message"] = None
    _project_active_branch_to_pipeline(pipeline)
    _persist_state_to_repository()

    return get_paper_pipeline(paper_id)


def mark_pipeline_step(
    paper_id: str,
    req: MarkPipelineStepRequest,
    actor_user_id: str,
    actor_email: str | None,
) -> PaperOut:
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")

    paper = _papers[paper_id]
    _require_paper_role(paper, actor_user_id, actor_email, {"host", "author"})
    _ensure_pipeline(paper)
    pipeline = paper["pipeline"]
    branch = _find_branch(pipeline, req.branch_id) if req.branch_id else _active_branch(pipeline)
    if not branch:
        raise HTTPException(status_code=404, detail="Pipeline branch not found")
    if branch.get("closed"):
        raise HTTPException(status_code=400, detail="Closed branches cannot be modified")

    steps = branch["steps"]
    step_map = {s["id"]: s for s in steps}

    if req.step_id not in step_map:
        raise HTTPException(status_code=400, detail=f"Unknown pipeline step: {req.step_id}")

    step = step_map[req.step_id]
    completed = set(branch.get("completed_step_ids", []))
    already_completed = req.step_id in completed

    if req.action == "skip":
        if not step.get("allow_skip", False):
            raise HTTPException(status_code=400, detail=f"Step '{req.step_id}' cannot be skipped.")
        if not req.confirm_skip:
            pipeline["pending_confirmation_message"] = (
                f"Step '{step['label']}' will be skipped. Confirm to proceed."
            )
            _project_active_branch_to_pipeline(pipeline)
            _persist_state_to_repository()
            return _build_paper_out(paper)

    if (
        req.action == "complete"
        and already_completed
        and step.get("requires_confirmation_on_repeat", False)
        and not req.confirm_repeat
    ):
        pipeline["pending_confirmation_message"] = (
            f"Step '{step['label']}' has already run once. Confirm to run it again."
        )
        _project_active_branch_to_pipeline(pipeline)
        _persist_state_to_repository()
        return _build_paper_out(paper)

    completed.add(req.step_id)
    branch["completed_step_ids"] = [sid for sid in [s["id"] for s in steps] if sid in completed]
    pipeline["pending_confirmation_message"] = None

    if branch.get("current_step_id") == req.step_id:
        branch["current_step_id"] = _next_enabled_step_id(steps, req.step_id)

    if req.step_id == "ai_review" and req.action == "complete":
        # Once AI review is done, move forward automatically.
        branch["current_step_id"] = _next_enabled_step_id(steps, req.step_id)

    if req.step_id == "review_done" and req.action == "complete":
        pending_req = paper.get("author_submission_request")
        if pending_req and pending_req.get("status") == "pending":
            pending_req["status"] = "approved"
            pending_req["resolved_at"] = datetime.utcnow()

    _project_active_branch_to_pipeline(pipeline)

    mapped_status = _step_id_to_status(pipeline.get("current_step_id", ""))
    if mapped_status:
        prev_status = paper.get("status")
        paper["status"] = mapped_status
        _sync_active_branch_from_status(paper, prev_status)
    _persist_state_to_repository()

    return _build_paper_out(paper)


def update_paper_status(
    paper_id: str,
    req: UpdatePaperStatusRequest,
    actor_user_id: str,
    actor_email: str | None,
) -> PaperOut:
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")
    
    if req.status not in ["draft", "waiting", "reviewing", "review_done", "published"]:
        raise HTTPException(status_code=400, detail=f"Invalid status: {req.status}")
    
    paper = _papers[paper_id]
    _require_paper_role(paper, actor_user_id, actor_email, {"host", "author"})
    _ensure_pipeline(paper)
    pipeline = paper["pipeline"]
    active_branch = _active_branch(pipeline)

    if req.status == "published":
        can_publish, missing_steps = _can_publish_from_branch(pipeline, active_branch)
        if not can_publish:
            raise HTTPException(
                status_code=400,
                detail=(
                    "Cannot publish from this branch yet. Missing required steps: "
                    + ", ".join(missing_steps)
                ),
            )

    if req.status == "reviewing" and len(paper.get("reviewer_ids", [])) == 0:
        raise HTTPException(
            status_code=400,
            detail="Cannot transition to 'In Review'. Please assign at least 1 reviewer first."
        )

    prev_status = paper["status"]
    paper["status"] = req.status
    _sync_active_branch_from_status(paper, prev_status)

    if req.status == "reviewing" and prev_status != "reviewing":
        paper["review_started_at"] = _today_str()
        upsert_paper_deadline_range(paper_id)

    # If paper leaves active review flow, clear reviewer-specific deadline events.
    if req.status in ["draft", "published"]:
        remove_all_review_deadlines_for_paper(paper_id)

    if req.status == "published":
        active_branch["closed"] = True
        pipeline["pending_confirmation_message"] = None
        _project_active_branch_to_pipeline(pipeline)

    _persist_state_to_repository()
        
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
    if reviewer_id in paper.get("author_ids", []):
        raise HTTPException(
            status_code=400,
            detail="An author of the paper cannot be assigned as its reviewer."
        )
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
    _persist_state_to_repository()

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
    if reviewer_id not in _reviewers:
        raise HTTPException(status_code=404, detail=f"Reviewer '{reviewer_id}' not found")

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

    _persist_state_to_repository()

    return _build_paper_out(paper)


def mark_reviewer_completion(
    paper_id: str,
    reviewer_id: str,
    req: ReviewerCompletionRequest,
) -> PaperOut:
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")
    if reviewer_id not in _reviewers:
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
        prev_status = paper.get("status")
        paper["status"] = "review_done"
        _sync_active_branch_from_status(paper, prev_status)
    elif paper.get("status") == "review_done":
        prev_status = paper.get("status")
        paper["status"] = "reviewing"
        _sync_active_branch_from_status(paper, prev_status)

    _persist_state_to_repository()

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
    _ensure_pipeline(paper)
    pipeline = paper["pipeline"]
    branch = _active_branch(pipeline)

    if branch.get("current_step_id") != "review_done":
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
    _persist_state_to_repository()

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
        _persist_state_to_repository()
        return _build_paper_out(paper)

    _ensure_pipeline(paper)
    pipeline = paper["pipeline"]
    branch = _active_branch(pipeline)
    steps = branch["steps"]
    step_map = {s["id"]: s for s in steps}

    if "review_done" not in step_map:
        raise HTTPException(status_code=400, detail="Current branch does not include review_done step.")

    completed = set(branch.get("completed_step_ids", []))
    completed.add("review_done")
    branch["completed_step_ids"] = [sid for sid in [s["id"] for s in steps] if sid in completed]

    if branch.get("current_step_id") == "review_done":
        branch["current_step_id"] = _next_enabled_step_id(steps, "review_done")

    pipeline["pending_confirmation_message"] = None
    _project_active_branch_to_pipeline(pipeline)

    mapped_status = _step_id_to_status(pipeline.get("current_step_id", ""))
    if mapped_status:
        prev_status = paper.get("status")
        paper["status"] = mapped_status
        _sync_active_branch_from_status(paper, prev_status)
    _persist_state_to_repository()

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
    _persist_state_to_repository()

    if req.type == "decline":
        reviewer_name = _reviewers.get(reviewer_id, {}).get("name", reviewer_id)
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
    _persist_state_to_repository()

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
    _persist_state_to_repository()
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
            _persist_state_to_repository()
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
            _persist_state_to_repository()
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
    _persist_state_to_repository()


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
            _persist_state_to_repository()
            return


def remove_reviewer_deadline(paper_id: str, reviewer_id: str):
    """Remove a reviewer's review_deadline event (called on unassign / decline accept)."""
    global _calendar_events
    _calendar_events = [
        e for e in _calendar_events
        if not (e["type"] == "review_deadline" and e.get("paper_id") == paper_id and e.get("reviewer_id") == reviewer_id)
    ]
    _persist_state_to_repository()


def remove_all_review_deadlines_for_paper(paper_id: str):
    """Remove all review deadline events for a paper when it leaves review flow."""
    global _calendar_events
    _calendar_events = [
        e for e in _calendar_events
        if not (e["type"] == "review_deadline" and e.get("paper_id") == paper_id)
    ]
    _persist_state_to_repository()


def update_calendar_event_date(event_id: str, new_date: str) -> CalendarEvent:
    """Update the date of a calendar event."""
    for ev in _calendar_events:
        if ev["id"] == event_id:
            ev["date"] = new_date
            if ev.get("type") == "paper_deadline" and ev.get("paper_id") in _papers:
                _papers[ev["paper_id"]]["deadline_date"] = new_date
            _persist_state_to_repository()
            return CalendarEvent(**ev)
    raise HTTPException(status_code=404, detail="Calendar event not found")
