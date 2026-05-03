"""Supabase data-access layer for the new paper review schema.

Every public function here returns plain dicts (Supabase response
``.data``) rather than Pydantic models — translating into models is
the service layer's job. This keeps the repository purely about
storage and lets the service layer compose multiple queries.
"""
from __future__ import annotations

from datetime import date, datetime
from typing import Any, Iterable

from postgrest.exceptions import APIError

from app.db.db import supabase, db_call

from app.papers.enums import (
    PaperStatus,
    ReviewerRequestStatus,
    ReviewerRequestType,
    ReviewerStatus,
)
from app.papers.models import ConflictError

# ---------------------------------------------------------------------------
# Tables
# ---------------------------------------------------------------------------
PAPERS = "papers"
PAPER_AUTHORS = "paper_authors"
PAPER_REVIEWERS = "paper_reviewers"
PAPER_REVIEWER_REQUESTS = "paper_reviewer_requests"
PAPER_REVIEWS_META = "paper_reviews_meta"
REVIEW_RATINGS = "review_ratings"
PAPER_ACTIVITY = "paper_activity"
REVIEW_DEADLINE_REMINDERS = "review_deadline_reminders"

USERS = "users"
LABS = "lab_management_labs"
MEMBERSHIPS = "lab_management_memberships"



# Local shim that bridges the existing factory-style call sites to the
# centralized ``db_call`` retry helper in app.db.db.
def _exec(factory):
    return db_call(lambda: factory().execute())


# ---------------------------------------------------------------------------
# papers
# ---------------------------------------------------------------------------


def list_archived_paper_ids_for_url(lab_id: str, overleaf_url: str) -> list[str]:
    """Return IDs of soft-deleted papers with the same URL in this lab."""
    rows = (
        _exec(
            lambda: supabase.table(PAPERS)
            .select("id")
            .eq("lab_id", lab_id)
            .eq("overleaf_url", overleaf_url)
            .not_.is_("deleted_at", "null")
        ).data
        or []
    )
    return [r["id"] for r in rows]


def insert_paper(
    *,
    lab_id: str,
    overleaf_url: str,
    overleaf_invite_url: str = "",
    main_tex_path: str | None = None,
    created_by: str,
    title: str = "",
    round_: int | None = None,
) -> dict[str, Any]:
    # If this URL was previously archived in this lab, continue from that round.
    if round_ is None:
        round_ = 1
        archived_rows = (
            _exec(
                lambda: supabase.table(PAPERS)
                .select("round")
                .eq("lab_id", lab_id)
                .eq("overleaf_url", overleaf_url)
                .not_.is_("deleted_at", "null")
                .order("round", desc=True)
                .limit(1)
            ).data
            or []
        )
        if archived_rows:
            round_ = int(archived_rows[0]["round"]) + 1

    try:
        row: dict[str, Any] = {
            "lab_id": lab_id,
            "overleaf_url": overleaf_url,
            "overleaf_invite_url": overleaf_invite_url,
            "title": title,
            "round": round_,
            "created_by": created_by,
        }
        if main_tex_path:
            row["main_tex_path"] = main_tex_path
        result = _exec(lambda: supabase.table(PAPERS).insert(row))
    except APIError as exc:
        # Duplicate overleaf_url → unique violation (Postgres code 23505)
        msg = str(exc).lower()
        if "duplicate" in msg or "unique" in msg or "23505" in msg:
            raise ConflictError("A paper with this Overleaf URL already exists.")
        raise
    rows = result.data or []
    if not rows:
        raise RuntimeError("paper insert returned no rows")
    paper = rows[0]
    # Seed meta row with defaults
    _exec(
        lambda: supabase.table(PAPER_REVIEWS_META).insert({"paper_id": paper["id"]})
    )
    return paper


def get_paper(paper_id: str) -> dict[str, Any] | None:
    res = _exec(
        lambda: supabase.table(PAPERS).select("*").eq("id", paper_id).limit(1)
    )
    rows = res.data or []
    return rows[0] if rows else None


def list_papers(lab_id: str | None = None) -> list[dict[str, Any]]:
    def factory():
        q = (
            supabase.table(PAPERS)
            .select("*")
            .is_("deleted_at", "null")
            .order("created_at", desc=True)
        )
        if lab_id:
            q = q.eq("lab_id", lab_id)
        return q

    res = _exec(factory)
    return res.data or []


def count_papers(lab_id: str) -> int:
    """Count non-deleted papers in a lab."""
    res = _exec(
        lambda: supabase.table(PAPERS)
        .select("id", count="exact")
        .eq("lab_id", lab_id)
        .is_("deleted_at", "null")
    )
    return res.count or 0


def archive_paper(paper_id: str, deleted_by: str) -> None:
    """Soft-archive a paper so round/reviewer history remains available."""
    now = datetime.utcnow().isoformat()
    _exec(
        lambda: supabase.table(PAPERS)
        .update({"deleted_at": now, "deleted_by": deleted_by, "updated_at": now})
        .eq("id", paper_id)
    )


def hard_delete_paper(paper_id: str) -> None:
    """Permanently remove a paper and all archived copies with the same URL."""
    # Resolve the paper's lab + URL so we can wipe archived history too.
    row = get_paper(paper_id)
    _exec(
        lambda: supabase.table(PAPERS)
        .delete()
        .eq("id", paper_id)
    )
    if row:
        lab_id = row.get("lab_id")
        overleaf_url = row.get("overleaf_url")
        if lab_id and overleaf_url:
            _exec(
                lambda: supabase.table(PAPERS)
                .delete()
                .eq("lab_id", lab_id)
                .eq("overleaf_url", overleaf_url)
                .not_.is_("deleted_at", "null")
            )


def find_latest_deleted_paper_by_url(
    lab_id: str, overleaf_url: str
) -> dict[str, Any] | None:
    res = _exec(
        lambda: supabase.table(PAPERS)
        .select("*")
        .eq("lab_id", lab_id)
        .eq("overleaf_url", overleaf_url)
        .not_.is_("deleted_at", "null")
        .order("round", desc=True)
        .order("created_at", desc=True)
        .limit(1)
    )
    rows = res.data or []
    return rows[0] if rows else None


def list_previous_round_reviewers(
    lab_id: str, overleaf_url: str, current_paper_id: str
) -> list[dict[str, Any]]:
    paper_res = _exec(
        lambda: supabase.table(PAPERS)
        .select("id")
        .eq("lab_id", lab_id)
        .eq("overleaf_url", overleaf_url)
        .not_.is_("deleted_at", "null")
        .neq("id", current_paper_id)
    )
    paper_ids = [row["id"] for row in (paper_res.data or [])]
    if not paper_ids:
        return []

    res = _exec(
        lambda: supabase.table(PAPER_REVIEWERS)
        .select(
            "paper_id, round, status, assigned_at, completed_at, "
            "users!inner(id, email, display_name, photo_url)"
        )
        .in_("paper_id", paper_ids)
        .order("round")
        .order("assigned_at")
    )
    return res.data or []


def update_paper_title(paper_id: str, title: str) -> None:
    _exec(
        lambda: supabase.table(PAPERS)
        .update({"title": title, "updated_at": datetime.utcnow().isoformat()})
        .eq("id", paper_id)
    )


def update_paper_fields(paper_id: str, **fields: Any) -> None:
    """Update nullable columns on the papers table. None values are written as SQL NULL."""
    if not fields:
        return
    payload: dict[str, Any] = dict(fields)
    payload["updated_at"] = datetime.utcnow().isoformat()
    _exec(lambda: supabase.table(PAPERS).update(payload).eq("id", paper_id))


def update_paper_ai_suggestions(paper_id: str, suggestions: dict) -> None:
    update_paper_fields(paper_id, ai_suggestions=suggestions)


def update_paper_parse_cache(paper_id: str, parse_out: dict) -> None:
    update_paper_fields(paper_id, paper_parse_cache=parse_out)


def transition_paper_status(
    paper_id: str, expected: PaperStatus, target: PaperStatus
) -> dict[str, Any]:
    """Conditional update: only succeeds if current status matches ``expected``
    (including legacy v1 aliases for that status).

    Raises ConflictError when the precondition has changed.
    """
    res = _exec(
        lambda: supabase.table(PAPERS)
        .update(
            {
                "status": target.value,
                "updated_at": datetime.utcnow().isoformat(),
            }
        )
        .eq("id", paper_id)
        .eq("status", expected.value)
    )
    rows = res.data or []
    if not rows:
        # Re-read to confirm — some PostgREST configs do not return the
        # updated row, in which case we have to verify directly.
        current = get_paper(paper_id)
        if current and current.get("status") == target.value:
            return current
        raise ConflictError(
            f"Paper {paper_id} is not in expected state "
            f"{expected.value} (got {current and current.get('status')})"
        )
    return rows[0]


def restart_round(paper_id: str) -> dict[str, Any]:
    """Increment round and reset to WAITING_FOR_REVIEW atomically.

    The current paper row is read to compute the next round, then a
    conditional update locks against concurrent restarts using the
    current ``round`` value as the optimistic lock.
    """
    current = get_paper(paper_id)
    if not current:
        raise ConflictError(f"Paper {paper_id} not found")
    next_round = int(current["round"]) + 1
    res = _exec(
        lambda: supabase.table(PAPERS)
        .update(
            {
                "status": PaperStatus.WAITING_FOR_REVIEW.value,
                "round": next_round,
                "updated_at": datetime.utcnow().isoformat(),
            }
        )
        .eq("id", paper_id)
        .eq("round", current["round"])
    )
    rows = res.data or []
    if not rows:
        # Verify
        again = get_paper(paper_id)
        if again and again.get("round") == next_round:
            return again
        raise ConflictError("Concurrent restart detected; please retry")
    # Reset meta
    _exec(
        lambda: supabase.table(PAPER_REVIEWS_META)
        .update(
            {
                "citation_checked": False,
                "ai_review_started_at": None,
                "ai_review_done_at": None,
                "ai_review_error": None,
                "checklist_state": {},
                "updated_at": datetime.utcnow().isoformat(),
            }
        )
        .eq("paper_id", paper_id)
    )
    return rows[0]


# ---------------------------------------------------------------------------
# paper_authors
# ---------------------------------------------------------------------------


def insert_paper_authors(paper_id: str, user_ids: Iterable[str]) -> None:
    rows = [{"paper_id": paper_id, "user_id": uid} for uid in {*user_ids}]
    if not rows:
        return
    _exec(lambda: supabase.table(PAPER_AUTHORS).upsert(rows, on_conflict="paper_id,user_id"))


def list_paper_authors(paper_id: str) -> list[dict[str, Any]]:
    res = _exec(
        lambda: supabase.table(PAPER_AUTHORS)
        .select("user_id, users!inner(id, email, display_name, photo_url)")
        .eq("paper_id", paper_id)
    )
    return res.data or []


def list_paper_author_ids(paper_id: str) -> set[str]:
    res = _exec(
        lambda: supabase.table(PAPER_AUTHORS).select("user_id").eq("paper_id", paper_id)
    )
    return {row["user_id"] for row in (res.data or [])}


def delete_paper_author(paper_id: str, user_id: str) -> None:
    _exec(
        lambda: supabase.table(PAPER_AUTHORS)
        .delete()
        .eq("paper_id", paper_id)
        .eq("user_id", user_id)
    )


# ---------------------------------------------------------------------------
# paper_reviewers
# ---------------------------------------------------------------------------


def insert_paper_reviewers(
    paper_id: str,
    user_ids: Iterable[str],
    *,
    deadline: date | None,
    round_: int,
) -> list[dict[str, Any]]:
    rows = [
        {
            "paper_id": paper_id,
            "user_id": uid,
            "deadline": deadline.isoformat() if deadline else None,
            "round": round_,
            "status": ReviewerStatus.PENDING.value,
            "completed_at": None,
            "reason_text": None,
        }
        for uid in {*user_ids}
    ]
    if not rows:
        return []
    res = _exec(
        lambda: supabase.table(PAPER_REVIEWERS).upsert(
            rows, on_conflict="paper_id,user_id,round"
        )
    )
    return res.data or []


def list_paper_reviewers(
    paper_id: str, *, round_: int | None = None
) -> list[dict[str, Any]]:
    def factory():
        q = (
            supabase.table(PAPER_REVIEWERS)
            .select("*, users!inner(id, email, display_name, photo_url)")
            .eq("paper_id", paper_id)
            .order("assigned_at")
        )
        if round_ is not None:
            q = q.eq("round", round_)
        return q

    res = _exec(factory)
    return res.data or []


def get_reviewer_row(reviewer_id: str) -> dict[str, Any] | None:
    res = _exec(
        lambda: supabase.table(PAPER_REVIEWERS)
        .select("*, papers!inner(id, lab_id, status, round, title), users!inner(id, email, display_name, photo_url)")
        .eq("id", reviewer_id)
        .limit(1)
    )
    rows = res.data or []
    return rows[0] if rows else None


def update_reviewer_status_conditional(
    reviewer_id: str,
    *,
    expected: ReviewerStatus,
    target: ReviewerStatus,
    completed_at: datetime | None = None,
    reason_text: str | None = None,
) -> dict[str, Any]:
    payload: dict[str, Any] = {"status": target.value}
    if completed_at is not None:
        payload["completed_at"] = completed_at.isoformat()
    if reason_text is not None:
        payload["reason_text"] = reason_text
    res = _exec(
        lambda: supabase.table(PAPER_REVIEWERS)
        .update(payload)
        .eq("id", reviewer_id)
        .eq("status", expected.value)
    )
    rows = res.data or []
    if not rows:
        raise ConflictError(
            f"Reviewer {reviewer_id} is not in expected status {expected.value}"
        )
    return rows[0]


def update_reviewer_deadline(reviewer_id: str, deadline: date) -> None:
    _exec(
        lambda: supabase.table(PAPER_REVIEWERS)
        .update({"deadline": deadline.isoformat()})
        .eq("id", reviewer_id)
    )


def list_reviewers_with_deadlines() -> list[dict[str, Any]]:
    res = _exec(
        lambda: supabase.table(PAPER_REVIEWERS)
        .select(
            "id, paper_id, user_id, deadline, status, round, assigned_at, completed_at, "
            "papers!inner(id, lab_id, title, round, overleaf_url), "
            "users!inner(id, email, display_name, photo_url)"
        )
        .not_.is_("deadline", "null")
        .in_("status", [ReviewerStatus.PENDING.value, ReviewerStatus.RESCHEDULED.value])
    )
    return res.data or []


def count_pending_reviewers(paper_id: str, round_: int) -> int:
    res = _exec(
        lambda: supabase.table(PAPER_REVIEWERS)
        .select("id", count="exact")
        .eq("paper_id", paper_id)
        .eq("round", round_)
        .in_("status", [ReviewerStatus.PENDING.value, ReviewerStatus.RESCHEDULED.value])
    )
    return res.count or 0


def count_reviewers_by_status(paper_id: str, round_: int) -> dict[str, int]:
    """Return {status_value: count} for every reviewer in the round."""
    res = _exec(
        lambda: supabase.table(PAPER_REVIEWERS)
        .select("status")
        .eq("paper_id", paper_id)
        .eq("round", round_)
    )
    counts: dict[str, int] = {s.value: 0 for s in ReviewerStatus}
    for row in res.data or []:
        s = row.get("status")
        if s:
            counts[s] = counts.get(s, 0) + 1
    return counts


def delete_reviewer(reviewer_id: str) -> None:
    _exec(lambda: supabase.table(PAPER_REVIEWERS).delete().eq("id", reviewer_id))


def advance_to_review_done_rpc(paper_id: str) -> dict[str, Any] | None:
    """Call the Postgres function ``advance_to_review_done(paper_id)``.

    Returns the updated paper row or None if conditions weren't met.
    """
    try:
        result = supabase.rpc("advance_to_review_done", {"p_paper_id": paper_id}).execute()
    except Exception:
        # Fall through to manual implementation below
        return None
    rows = result.data or []
    return rows[0] if rows else None


def list_reviewers_with_deadlines() -> list[dict[str, Any]]:
    res = _exec(
        lambda: supabase.table(PAPER_REVIEWERS)
        .select(
            "id, user_id, paper_id, deadline, status, round, completed_at, "
            "papers!inner(id, lab_id, title, round, overleaf_url), "
            "users!inner(id, email, display_name, photo_url)"
        )
        .not_.is_("deadline", "null")
        .order("deadline")
        .order("assigned_at")
    )
    return res.data or []


def claim_review_deadline_reminder(
    *,
    reviewer_id: str,
    paper_id: str,
    reminder_kind: str,
    deadline: date,
    scheduled_for_iso: str,
) -> bool:
    try:
        _exec(
            lambda: supabase.table(REVIEW_DEADLINE_REMINDERS).insert(
                {
                    "reviewer_id": reviewer_id,
                    "paper_id": paper_id,
                    "reminder_kind": reminder_kind,
                    "deadline": deadline.isoformat(),
                    "scheduled_for": scheduled_for_iso,
                }
            )
        )
        return True
    except APIError as exc:
        msg = str(exc).lower()
        if "duplicate" in msg or "unique" in msg or "23505" in msg:
            return False
        raise


def release_review_deadline_reminder(
    *,
    reviewer_id: str,
    reminder_kind: str,
    deadline: date,
) -> None:
    _exec(
        lambda: supabase.table(REVIEW_DEADLINE_REMINDERS)
        .delete()
        .eq("reviewer_id", reviewer_id)
        .eq("reminder_kind", reminder_kind)
        .eq("deadline", deadline.isoformat())
    )


# ---------------------------------------------------------------------------
# paper_reviewer_requests
# ---------------------------------------------------------------------------


def insert_reviewer_request(
    *,
    reviewer_id: str,
    type_: ReviewerRequestType,
    reason: str,
    requested_date: date | None,
) -> dict[str, Any]:
    res = _exec(
        lambda: supabase.table(PAPER_REVIEWER_REQUESTS).insert(
            {
                "reviewer_id": reviewer_id,
                "type": type_.value,
                "reason": reason,
                "requested_date": requested_date.isoformat() if requested_date else None,
            }
        )
    )
    rows = res.data or []
    if not rows:
        raise RuntimeError("request insert returned no rows")
    return rows[0]


def get_request(request_id: str) -> dict[str, Any] | None:
    res = _exec(
        lambda: supabase.table(PAPER_REVIEWER_REQUESTS).select("*").eq("id", request_id).limit(1)
    )
    rows = res.data or []
    return rows[0] if rows else None


def list_pending_requests_for_paper(paper_id: str, round_: int) -> list[dict[str, Any]]:
    res = _exec(
        lambda: supabase.table(PAPER_REVIEWER_REQUESTS)
        .select("*, paper_reviewers!inner(paper_id, round)")
        .eq("paper_reviewers.paper_id", paper_id)
        .eq("paper_reviewers.round", round_)
        .eq("status", ReviewerRequestStatus.PENDING.value)
        .order("created_at")
    )
    return res.data or []


def list_pending_request_for_reviewer(reviewer_id: str) -> dict[str, Any] | None:
    res = _exec(
        lambda: supabase.table(PAPER_REVIEWER_REQUESTS)
        .select("*")
        .eq("reviewer_id", reviewer_id)
        .eq("status", ReviewerRequestStatus.PENDING.value)
        .order("created_at", desc=True)
        .limit(1)
    )
    rows = res.data or []
    return rows[0] if rows else None


def resolve_request_conditional(
    request_id: str, target: ReviewerRequestStatus
) -> dict[str, Any]:
    res = _exec(
        lambda: supabase.table(PAPER_REVIEWER_REQUESTS)
        .update(
            {
                "status": target.value,
                "resolved_at": datetime.utcnow().isoformat(),
            }
        )
        .eq("id", request_id)
        .eq("status", ReviewerRequestStatus.PENDING.value)
    )
    rows = res.data or []
    if not rows:
        raise ConflictError(f"Request {request_id} already resolved")
    return rows[0]


# ---------------------------------------------------------------------------
# paper_reviews_meta
# ---------------------------------------------------------------------------


def get_meta(paper_id: str) -> dict[str, Any]:
    res = _exec(
        lambda: supabase.table(PAPER_REVIEWS_META)
        .select("*")
        .eq("paper_id", paper_id)
        .limit(1)
    )
    rows = res.data or []
    if rows:
        return rows[0]
    # Defensive: ensure a row exists (upsert avoids duplicate-key on retry)
    _exec(lambda: supabase.table(PAPER_REVIEWS_META).upsert({"paper_id": paper_id}, on_conflict="paper_id"))
    return {
        "paper_id": paper_id,
        "global_deadline": None,
        "venue": None,
        "citation_checked": False,
        "ai_review_started_at": None,
        "ai_review_done_at": None,
        "ai_review_error": None,
        "checklist_state": {},
    }


def update_meta(paper_id: str, **fields: Any) -> dict[str, Any]:
    fields["updated_at"] = datetime.utcnow().isoformat()
    res = _exec(
        lambda: supabase.table(PAPER_REVIEWS_META)
        .update(fields)
        .eq("paper_id", paper_id)
    )
    rows = res.data or []
    return rows[0] if rows else get_meta(paper_id)


# ---------------------------------------------------------------------------
# review_ratings
# ---------------------------------------------------------------------------


def upsert_rating(
    *,
    paper_id: str,
    reviewer_id: str,
    rater_id: str,
    rating: int,
    reason_text: str | None,
    round_: int,
) -> dict[str, Any]:
    res = _exec(
        lambda: supabase.table(REVIEW_RATINGS).upsert(
            {
                "paper_id": paper_id,
                "reviewer_id": reviewer_id,
                "rater_id": rater_id,
                "rating": rating,
                "reason_text": reason_text,
                "round": round_,
            },
            on_conflict="reviewer_id,rater_id,round",
        )
    )
    rows = res.data or []
    return rows[0] if rows else {}


def list_ratings_for_paper(paper_id: str, round_: int) -> list[dict[str, Any]]:
    res = _exec(
        lambda: supabase.table(REVIEW_RATINGS)
        .select("*")
        .eq("paper_id", paper_id)
        .eq("round", round_)
    )
    return res.data or []


def list_completed_reviews_for_lab(lab_id: str) -> list[dict[str, Any]]:
    """Every paper_reviewers row with status COMPLETED for papers in
    this lab. The embedded ``papers`` join scopes to the lab; ``users``
    gives display info for the reviewer."""
    res = _exec(
        lambda: supabase.table(PAPER_REVIEWERS)
        .select(
            "id, user_id, paper_id, completed_at, round, "
            "papers!inner(id, lab_id, title), "
            "users!inner(id, email, display_name, photo_url)"
        )
        .eq("papers.lab_id", lab_id)
        .eq("status", ReviewerStatus.COMPLETED.value)
        .not_.is_("completed_at", "null")
    )
    return res.data or []


def list_ratings_for_lab(lab_id: str) -> list[dict[str, Any]]:
    """All review_ratings rows for papers in this lab, with the rated
    reviewer's user info embedded via paper_reviewers."""
    paper_res = _exec(
        lambda: supabase.table(PAPERS).select("id, title").eq("lab_id", lab_id)
    )
    paper_rows = paper_res.data or []
    if not paper_rows:
        return []

    paper_ids = [p["id"] for p in paper_rows]
    title_by_paper = {p["id"]: p.get("title") or "" for p in paper_rows}

    res = _exec(
        lambda: supabase.table(REVIEW_RATINGS)
        .select(
            "id, paper_id, reviewer_id, rater_id, rating, reason_text, round, created_at, "
            "paper_reviewers!inner(user_id, "
            "users!inner(id, email, display_name, photo_url))"
        )
        .in_("paper_id", paper_ids)
        .order("created_at", desc=True)
    )
    rows = res.data or []
    for row in rows:
        row["paper_title"] = title_by_paper.get(row["paper_id"], "")
    return rows


# ---------------------------------------------------------------------------
# paper_activity
# ---------------------------------------------------------------------------


def insert_activity(
    *,
    paper_id: str,
    lab_id: str,
    actor_id: str | None,
    event_type: str,
    payload: dict[str, Any],
) -> None:
    _exec(
        lambda: supabase.table(PAPER_ACTIVITY).insert(
            {
                "paper_id": paper_id,
                "lab_id": lab_id,
                "actor_id": actor_id,
                "event_type": event_type,
                "payload": payload,
            }
        )
    )


def list_activity_for_paper(paper_id: str, limit: int = 200) -> list[dict[str, Any]]:
    res = _exec(
        lambda: supabase.table(PAPER_ACTIVITY)
        .select("*")
        .eq("paper_id", paper_id)
        .order("created_at", desc=True)
        .limit(limit)
    )
    return res.data or []


def list_activity_for_lab(lab_id: str, limit: int = 200) -> list[dict[str, Any]]:
    res = _exec(
        lambda: supabase.table(PAPER_ACTIVITY)
        .select("*")
        .eq("lab_id", lab_id)
        .order("created_at", desc=True)
        .limit(limit)
    )
    return res.data or []


# ---------------------------------------------------------------------------
# Lab + user lookups (read-through to existing tables)
# ---------------------------------------------------------------------------


def get_user(user_id: str) -> dict[str, Any] | None:
    res = _exec(
        lambda: supabase.table(USERS)
        .select("id, email, display_name, photo_url")
        .eq("id", user_id)
        .limit(1)
    )
    rows = res.data or []
    return rows[0] if rows else None


def list_users(user_ids: Iterable[str]) -> list[dict[str, Any]]:
    ids = [*{*user_ids}]
    if not ids:
        return []
    res = _exec(
        lambda: supabase.table(USERS)
        .select("id, email, display_name, photo_url")
        .in_("id", ids)
    )
    return res.data or []


def get_lab(lab_id: str) -> dict[str, Any] | None:
    res = _exec(
        lambda: supabase.table(LABS).select("*").eq("id", lab_id).limit(1)
    )
    rows = res.data or []
    return rows[0] if rows else None


def list_lab_user_ids(lab_id: str) -> list[str]:
    """Return host_id + all member user_ids for a lab."""
    lab = get_lab(lab_id)
    if not lab:
        return []
    out = [lab["host_id"]]
    res = _exec(
        lambda: supabase.table(MEMBERSHIPS).select("user_id").eq("lab_id", lab_id)
    )
    for row in res.data or []:
        if row["user_id"] not in out:
            out.append(row["user_id"])
    return out


def list_active_workload(user_ids: Iterable[str]) -> dict[str, int]:
    """Active reviewer assignments per user via the
    ``active_reviewer_workload`` view."""
    ids = [*{*user_ids}]
    if not ids:
        return {}
    try:
        res = _exec(
            lambda: supabase.table("active_reviewer_workload")
            .select("user_id, active_count")
            .in_("user_id", ids)
        )
        return {r["user_id"]: int(r["active_count"]) for r in (res.data or [])}
    except Exception:
        # View not present yet (fresh DB before migration applied) — fall
        # back to a manual count.
        res = _exec(
            lambda: supabase.table(PAPER_REVIEWERS)
            .select("user_id, papers!inner(status, round), round")
            .in_("user_id", ids)
            .eq("status", ReviewerStatus.PENDING.value)
        )
        counts: dict[str, int] = {uid: 0 for uid in ids}
        for row in res.data or []:
            paper = row.get("papers") or {}
            if paper.get("status") in (
                PaperStatus.WAITING_FOR_REVIEW.value,
                PaperStatus.REVIEW_IN_PROGRESS.value,
            ) and row.get("round") == paper.get("round"):
                counts[row["user_id"]] = counts.get(row["user_id"], 0) + 1
        return counts


# ---------------------------------------------------------------------------
# reviewer reminders
# ---------------------------------------------------------------------------


def list_reviewers_with_deadlines() -> list[dict[str, Any]]:
    """Return all reviewers who have a deadline, joined with paper and user info."""
    res = _exec(
        lambda: supabase.table(PAPER_REVIEWERS)
        .select(
            "*, papers!inner(id, lab_id, title, round, overleaf_url), "
            "users!inner(id, email, display_name)"
        )
        .not_.is_("deadline", "null")
    )
    return res.data or []


def claim_review_deadline_reminder(
    reviewer_id: str,
    paper_id: str,
    reminder_kind: str,
    deadline: date,
    scheduled_for_iso: str,
) -> bool:
    """Record that a reminder was sent. Returns False if already exists (idempotency)."""
    try:
        _exec(
            lambda: supabase.table("review_deadline_reminders").insert(
                {
                    "reviewer_id": reviewer_id,
                    "paper_id": paper_id,
                    "reminder_kind": reminder_kind,
                    "deadline": deadline.isoformat(),
                    "scheduled_for": scheduled_for_iso,
                }
            )
        )
        return True
    except APIError as exc:
        msg = str(exc).lower()
        if "duplicate" in msg or "23505" in msg:
            return False
        raise


def release_review_deadline_reminder(
    reviewer_id: str,
    reminder_kind: str,
    deadline: date,
) -> None:
    """Remove a reminder record (e.g. if sending failed)."""
    _exec(
        lambda: supabase.table("review_deadline_reminders")
        .delete()
        .eq("reviewer_id", reviewer_id)
        .eq("reminder_kind", reminder_kind)
        .eq("deadline", deadline.isoformat())
    )
