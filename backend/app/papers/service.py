"""Paper review service — orchestrates state transitions, side effects,
and integrations. Pure business logic; HTTP concerns live in routes.py.
"""
from __future__ import annotations

import asyncio
import logging
import threading
from datetime import date, datetime
from typing import Any, Awaitable, Callable

from fastapi import HTTPException, status

from app.auth.auth_model import User

from app.db import paper_repository as repository

from . import activity, ai_client, author_matcher, notifications, scraper
from .author_matcher import CandidateUser
from .email_content import (
    build_message,
    paper_dashboard_url,
    paper_detail_lines,
    papers_dashboard_url,
    reviewer_dashboard_url,
)
from .enums import (
    ActorRole,
    PaperStatus,
    ReviewerRequestStatus,
    ReviewerRequestType,
    ReviewerStatus,
)
from .models import (
    ActivityOut,
    CandidateOut,
    ConflictError,
    PaperMetaOut,
    PaperOut,
    PreviousRoundReviewerOut,
    RatingItem,
    ReviewerDetailOut,
    ReviewerLeaderboardItem,
    ReviewerOut,
    ReviewerRatingDetail,
    ReviewerRequestOut,
    ReviewHeatmapItem,
    ReviewerScoreTimeseriesItem,
    ScrapeError,
    UpdateMetaRequest,
    UserBrief,
)
log = logging.getLogger(__name__)


def _notification_context(
    paper: dict[str, Any],
    *,
    meta: dict[str, Any] | None = None,
    lab: dict[str, Any] | None = None,
    dashboard_url: str | None = None,
    review_deadline: date | None = None,
    response_deadline: date | None = None,
    paper_deadline: date | None = None,
) -> list[str]:
    paper_id = str(paper["id"])
    meta_row = meta if meta is not None else repository.get_meta(paper_id)
    lab_row = lab if lab is not None else repository.get_lab(paper["lab_id"])
    host_name = None
    if lab_row:
        host_name = (
            lab_row.get("host_display_name")
            or lab_row.get("host_name")
            or lab_row.get("name")
            or "Lab host"
        )
    venue = meta_row.get("venue")
    if not venue and paper.get("venue_id"):
        venue = f"Configured venue (ID {paper['venue_id']})"

    return paper_detail_lines(
        title=paper.get("title") or paper_id,
        host_name=host_name,
        venue=venue,
        tag=paper.get("tag"),
        paper_type=paper.get("paper_type") or meta_row.get("paper_type"),
        round_=int(paper.get("round") or 1),
        review_deadline=review_deadline.isoformat() if review_deadline else None,
        response_deadline=response_deadline.isoformat() if response_deadline else None,
        paper_deadline=paper_deadline.isoformat() if paper_deadline else None,
        overleaf_url=paper.get("overleaf_url") or None,
        dashboard_url=dashboard_url,
    )


def _spawn_async(coro_factory: Callable[[], Awaitable[Any]]) -> None:
    """Run a coroutine fire-and-forget in a fresh daemon thread.

    FastAPI dispatches sync route handlers via a worker threadpool — those
    threads have no running event loop, so ``asyncio.create_task`` blows up
    with ``RuntimeError: no running event loop``. We sidestep that by
    starting a daemon thread that owns its own loop via ``asyncio.run``.
    The coroutine is constructed inside the new thread (lambda) so it
    binds to that thread's loop.
    """

    def runner() -> None:
        try:
            asyncio.run(coro_factory())
        except Exception:
            log.exception("background task crashed")

    threading.Thread(target=runner, daemon=True).start()


# ---------------------------------------------------------------------------
# Authorization helpers
# ---------------------------------------------------------------------------


def _resolve_role(paper: dict[str, Any], user: User) -> ActorRole:
    """Determine the actor's role for a single paper.

    Priority: HOST > AUTHOR > REVIEWER > MEMBER. Non-members raise 403.
    """
    lab = repository.get_lab(paper["lab_id"])
    if not lab:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Lab not found")

    user_id = str(user.id)

    if lab["host_id"] == user_id:
        return ActorRole.HOST

    if user_id in repository.list_paper_author_ids(paper["id"]):
        return ActorRole.AUTHOR

    reviewers = repository.list_paper_reviewers(paper["id"], round_=int(paper["round"]))
    for r in reviewers:
        if r["user_id"] == user_id:
            return ActorRole.REVIEWER

    # Lab member?
    if user_id in repository.list_lab_user_ids(paper["lab_id"]):
        return ActorRole.MEMBER

    raise HTTPException(status.HTTP_403_FORBIDDEN, "Not a member of this lab")


def _require(role: ActorRole, allowed: set[ActorRole]) -> None:
    if role not in allowed:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            f"Requires one of {[r.value for r in allowed]}; you are {role.value}",
        )


def _require_lab_member(lab_id: str, user: User) -> None:
    lab = repository.get_lab(lab_id)
    if not lab:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Lab not found")
    user_id = str(user.id)
    if lab["host_id"] == user_id:
        return
    if user_id in repository.list_lab_user_ids(lab_id):
        return
    raise HTTPException(status.HTTP_403_FORBIDDEN, "Not a member of this lab")


# ---------------------------------------------------------------------------
# Builders
# ---------------------------------------------------------------------------


def _user_brief(row: dict[str, Any]) -> UserBrief:
    return UserBrief(
        id=row["id"],
        display_name=row.get("display_name") or (row.get("email") or "unknown").split("@")[0],
        email=row.get("email"),
        photo_url=row.get("photo_url"),
    )


def _build_reviewer(
    reviewer_row: dict[str, Any],
    pending_request: dict[str, Any] | None,
) -> ReviewerOut:
    user_row = reviewer_row.get("users") or {}
    return ReviewerOut(
        id=reviewer_row["id"],
        user=_user_brief(user_row | {"id": reviewer_row["user_id"]}),
        status=ReviewerStatus(reviewer_row["status"]),
        deadline=_parse_date(reviewer_row.get("deadline")),
        assigned_at=_parse_dt(reviewer_row["assigned_at"]),
        completed_at=_parse_dt(reviewer_row.get("completed_at")),
        reason_text=reviewer_row.get("reason_text"),
        round=int(reviewer_row["round"]),
        pending_request=_build_request(pending_request) if pending_request else None,
    )


def _build_request(row: dict[str, Any]) -> ReviewerRequestOut:
    return ReviewerRequestOut(
        id=row["id"],
        type=ReviewerRequestType(row["type"]),
        reason=row["reason"],
        requested_date=_parse_date(row.get("requested_date")),
        status=ReviewerRequestStatus(row["status"]),
        created_at=_parse_dt(row["created_at"]),
        resolved_at=_parse_dt(row.get("resolved_at")),
    )


def _paper_notification_recipient_ids(paper_id: str) -> tuple[list[str], list[str]]:
    author_ids = set(repository.list_paper_author_ids(paper_id))
    reviewer_ids = {
        reviewer["user_id"]
        for reviewer in repository.list_paper_reviewers(paper_id)
        if reviewer.get("user_id")
    }
    reviewer_ids -= author_ids
    return list(author_ids), list(reviewer_ids)


def _build_previous_round_reviewer(row: dict[str, Any]) -> PreviousRoundReviewerOut:
    user_row = row.get("users") or {}
    return PreviousRoundReviewerOut(
        paper_id=row["paper_id"],
        round=int(row["round"]),
        reviewer=_user_brief(user_row),
        status=ReviewerStatus(row["status"]),
        assigned_at=_parse_dt(row["assigned_at"]),
        completed_at=_parse_dt(row.get("completed_at")),
    )


def _parse_date(value: Any) -> date | None:
    if not value:
        return None
    if isinstance(value, date):
        return value
    return date.fromisoformat(str(value)[:10])


def _parse_dt(value: Any) -> datetime | None:
    if not value:
        return None
    if isinstance(value, datetime):
        return value
    s = str(value)
    if s.endswith("Z"):
        s = s[:-1] + "+00:00"
    try:
        return datetime.fromisoformat(s)
    except ValueError:
        # Fallback: use dateutil for robust ISO parsing (handles variable-length microseconds)
        from dateutil import parser as dateutil_parser
        try:
            return dateutil_parser.isoparse(s)
        except Exception:
            return None



_V1_STATUS_MAP: dict[str, PaperStatus] = {
    # v1 lowercase statuses → nearest v2 equivalent
    "pending":              PaperStatus.WAITING_FOR_REVIEW,
    "reviewer_assignment":  PaperStatus.WAITING_FOR_REVIEW,
    "venue_decision":       PaperStatus.WAITING_FOR_REVIEW,
    "in_review":            PaperStatus.REVIEW_IN_PROGRESS,
    "reviewing":            PaperStatus.REVIEW_IN_PROGRESS,
    "review_done":          PaperStatus.REVIEW_DONE,
    "accepted":             PaperStatus.READY_TO_SUBMIT,
    "rejected":             PaperStatus.REVIEW_DONE,
    "change_required":      PaperStatus.REVIEW_DONE,
    "paper_submitted":      PaperStatus.REVIEW_DONE,
    "published":            PaperStatus.READY_TO_SUBMIT,
}


def _parse_status(raw: Any) -> PaperStatus:
    if isinstance(raw, PaperStatus):
        return raw
    s = str(raw) if raw is not None else ""
    if s in _V1_STATUS_MAP:
        return _V1_STATUS_MAP[s]
    try:
        return PaperStatus(s)
    except ValueError:
        return PaperStatus.WAITING_FOR_REVIEW


def _build_paper(paper_row: dict[str, Any]) -> PaperOut:
    paper_id = paper_row["id"]
    round_ = int(paper_row.get("round") or 1)

    author_rows = repository.list_paper_authors(paper_id)
    authors = [
        _user_brief((row.get("users") or {}) | {"id": row["user_id"]})
        for row in author_rows
    ]

    reviewer_rows = repository.list_paper_reviewers(paper_id, round_=round_)
    pending_requests = repository.list_pending_requests_for_paper(paper_id, round_)
    pending_by_reviewer = {r["reviewer_id"]: r for r in pending_requests}

    reviewers = [_build_reviewer(r, pending_by_reviewer.get(r["id"])) for r in reviewer_rows]
    previous_round_reviewers: list[PreviousRoundReviewerOut] = []
    if round_ > 1:
        previous_rows: list[dict[str, Any]] = []
        seen_by_round: dict[int, set[str]] = {}

        def _absorb_previous_reviewers(pid: str, cap_round: int | None = None) -> None:
            for row in repository.list_paper_reviewers(pid):
                row_round = int(row.get("round") or 1)
                if cap_round is not None and row_round >= cap_round:
                    continue
                user_id = str(row["user_id"])
                seen_users = seen_by_round.setdefault(row_round, set())
                if user_id in seen_users:
                    continue
                seen_users.add(user_id)
                previous_rows.append(row)

        _absorb_previous_reviewers(paper_id, cap_round=round_)
        overleaf_url = paper_row.get("overleaf_url", "")
        if overleaf_url:
            for archived_id in repository.list_archived_paper_ids_for_url(
                paper_row["lab_id"],
                overleaf_url,
            ):
                _absorb_previous_reviewers(archived_id)

        previous_round_reviewers = [
            _build_previous_round_reviewer(row)
            for row in sorted(previous_rows, key=lambda r: (int(r.get("round") or 1), r.get("assigned_at") or ""))
        ]

    meta = repository.get_meta(paper_id)
    checklist_state = meta.get("checklist_state") or {}

    # Compute global_deadline live from active reviewers so it's never stale.
    _active = {ReviewerStatus.PENDING.value, ReviewerStatus.RESCHEDULED.value}
    _active_deadlines = [
        r["deadline"]
        for r in reviewer_rows
        if r.get("status") in _active and r.get("deadline")
    ]
    computed_global_deadline = _parse_date(max(_active_deadlines)) if _active_deadlines else _parse_date(meta.get("global_deadline"))

    meta_out = PaperMetaOut(
        paper_deadline=_parse_date(meta.get("paper_deadline")),
        global_deadline=computed_global_deadline,
        response_deadline=_parse_date(meta.get("response_deadline")),
        venue=meta.get("venue"),
        tag=paper_row.get("tag"),
        paper_type=paper_row.get("paper_type"),
        citation_checked=bool(meta.get("citation_checked")),
        format_checked=bool(meta.get("format_checked") or checklist_state.get("format_checked")),
        ai_review_started_at=_parse_dt(meta.get("ai_review_started_at")),
        ai_review_done_at=_parse_dt(meta.get("ai_review_done_at")),
        ai_review_error=meta.get("ai_review_error"),
        checklist_state=checklist_state,
    )

    return PaperOut(
        id=paper_row["id"],
        lab_id=paper_row["lab_id"],
        overleaf_url=paper_row["overleaf_url"],
        title=paper_row.get("title") or "",
        status=_parse_status(paper_row["status"]),
        round=round_,
        authors=authors,
        reviewers=reviewers,
        previous_round_reviewers=previous_round_reviewers,
        meta=meta_out,
        ai_suggestions=paper_row.get("ai_suggestions"),
        paper_parse_cache=paper_row.get("paper_parse_cache"),
        citation_check_results=_get_latest_analysis_run_results(paper_id),
        venue_id=paper_row.get("venue_id"),
        created_by=paper_row.get("created_by"),
        created_at=_parse_dt(paper_row["created_at"]),
        updated_at=_parse_dt(paper_row["updated_at"]),
        pending_request_count=len(pending_requests),
    )


# ---------------------------------------------------------------------------
# Public service functions
# ---------------------------------------------------------------------------


async def create_paper(
    actor: User, *, overleaf_url: str, overleaf_invite_url: str = "", main_tex_path: str | None = None, lab_id: str
) -> PaperOut:
    _require_lab_member(lab_id, actor)

    previous_paper = repository.find_latest_deleted_paper_by_url(lab_id, overleaf_url)
    round_ = int(previous_paper["round"]) + 1 if previous_paper else 1

    try:
        paper_row = repository.insert_paper(
            lab_id=lab_id,
            overleaf_url=overleaf_url,
            overleaf_invite_url=overleaf_invite_url,
            main_tex_path=main_tex_path,
            created_by=str(actor.id),
            round_=round_,
        )
    except ConflictError as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, str(exc))

    paper_id = paper_row["id"]

    # Best-effort scrape (does not block paper creation on failure)
    try:
        scraped = await scraper.scrape_overleaf(overleaf_url)
        title = scraped.get("title") or ""
        scraped_authors: list[str] = scraped.get("authors") or []  # type: ignore[assignment]
    except ScrapeError as exc:
        log.warning("scrape failed for paper %s: %s", paper_id, exc)
        title = ""
        scraped_authors = []

    if title:
        repository.update_paper_title(paper_id, title)
        paper_row["title"] = title

    if scraped_authors:
        lab_user_ids = repository.list_lab_user_ids(lab_id)
        candidate_rows = repository.list_users(lab_user_ids)
        candidates = [
            CandidateUser(
                user_id=row["id"],
                display_name=row.get("display_name") or "",
                email=row.get("email"),
            )
            for row in candidate_rows
        ]
        matched_ids = author_matcher.match_authors(scraped_authors, candidates)
        if matched_ids:
            repository.insert_paper_authors(paper_id, matched_ids)

    activity.log(
        paper_id=paper_id,
        lab_id=lab_id,
        actor_id=str(actor.id),
        event_type=activity.EVT_PAPER_CREATED,
        payload={
            "title": title,
            "scraped_authors": scraped_authors,
            "matched_count": len(repository.list_paper_author_ids(paper_id)),
        },
    )

    return _build_paper(repository.get_paper(paper_id) or paper_row)


def get_paper(paper_id: str, actor: User) -> PaperOut:
    paper = _load_paper_or_404(paper_id)
    _resolve_role(paper, actor)  # 403 if not a member
    return _build_paper(paper)


def update_meta(paper_id: str, body: UpdateMetaRequest, actor: User) -> PaperOut:
    paper = _load_paper_or_404(paper_id)
    _resolve_role(paper, actor)
    # Use exclude_unset so explicit null values (e.g. tag=null to clear) are included
    all_fields = body.model_dump(exclude_unset=True)

    # tag and paper_type live on the papers table; venue lives in paper_reviews_meta
    paper_fields = {k: all_fields.pop(k) for k in ("tag", "paper_type") if k in all_fields}
    if paper_fields:
        repository.update_paper_fields(paper_id, **paper_fields)
    if all_fields:
        meta_fields = {k: v for k, v in all_fields.items() if v is not None}
        if meta_fields:
            repository.update_meta(paper_id, **meta_fields)

    return _build_paper(_load_paper_or_404(paper_id))


def set_venue(paper_id: str, venue_id: int, actor: User) -> PaperOut:
    paper = _load_paper_or_404(paper_id)
    _resolve_role(paper, actor)
    repository.update_paper_fields(paper_id, venue_id=venue_id)
    return _build_paper(_load_paper_or_404(paper_id))


def list_papers(actor: User, *, lab_id: str) -> list[PaperOut]:
    _require_lab_member(lab_id, actor)
    rows = repository.list_papers(lab_id=lab_id)
    return [_build_paper(r) for r in rows]


def list_reviewer_candidates(paper_id: str, actor: User) -> list[CandidateOut]:
    paper = _load_paper_or_404(paper_id)
    role = _resolve_role(paper, actor)
    _require(role, {ActorRole.HOST})

    lab_id = paper["lab_id"]
    lab = repository.get_lab(lab_id)
    if not lab:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Lab not found")

    excluded = {lab["host_id"]}
    excluded.update(repository.list_paper_author_ids(paper_id))
    # Exclude active reviewers (PENDING/RESCHEDULED/COMPLETED) — DECLINED reviewers
    # remain visible so the host can re-assign them.
    current_round = int(paper["round"])
    active_statuses = {
        ReviewerStatus.PENDING.value,
        ReviewerStatus.RESCHEDULED.value,
        ReviewerStatus.COMPLETED.value,
    }
    for r in repository.list_paper_reviewers(paper_id, round_=current_round):
        if r.get("status") in active_statuses:
            excluded.add(r["user_id"])

    eligible_ids = [uid for uid in repository.list_lab_user_ids(lab_id) if uid not in excluded]
    user_rows = repository.list_users(eligible_ids)
    workload = repository.list_active_workload(eligible_ids)

    # Build per-user round history from current paper and archived predecessors
    previous_rounds_map: dict[str, set[int]] = {}

    def _absorb_reviewers(pid: str, cap_round: int | None = None) -> None:
        for r in repository.list_paper_reviewers(pid):
            r_round = int(r.get("round") or 1)
            if cap_round is not None and r_round >= cap_round:
                continue
            previous_rounds_map.setdefault(r["user_id"], set()).add(r_round)

    if current_round > 1:
        _absorb_reviewers(paper_id, cap_round=current_round)

    overleaf_url = paper.get("overleaf_url", "")
    if overleaf_url:
        for archived_id in repository.list_archived_paper_ids_for_url(lab_id, overleaf_url):
            _absorb_reviewers(archived_id)

    candidates = [
        CandidateOut(
            user=_user_brief(row),
            active_count=workload.get(row["id"], 0),
            previous_rounds=sorted(previous_rounds_map.get(row["id"], set())),
        )
        for row in user_rows
    ]
    # Prefer lower workload first; only use previous-round history as a tie-breaker.
    candidates.sort(key=lambda c: (
        c.active_count,
        1 if c.previous_rounds else 0,
        c.user.display_name.lower(),
    ))
    return candidates


def list_author_candidates(paper_id: str, actor: User) -> list[UserBrief]:
    """Lab members eligible to be added as authors after paper creation.

    Excludes the host, existing authors, and anyone who has been a
    reviewer on this paper in any round (regardless of status). A
    reviewer cannot also be an author of the paper they review.
    """
    paper = _load_paper_or_404(paper_id)
    role = _resolve_role(paper, actor)
    _require(role, {ActorRole.HOST})

    lab = repository.get_lab(paper["lab_id"])
    if not lab:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Lab not found")

    excluded = {lab["host_id"]}
    excluded.update(repository.list_paper_author_ids(paper_id))
    for reviewer in repository.list_paper_reviewers(paper_id):
        excluded.add(reviewer["user_id"])

    eligible_ids = [
        uid for uid in repository.list_lab_user_ids(paper["lab_id"]) if uid not in excluded
    ]
    user_rows = repository.list_users(eligible_ids)
    briefs = [_user_brief(row) for row in user_rows]
    briefs.sort(key=lambda user: user.display_name.lower())
    return briefs


def add_authors(paper_id: str, actor: User, *, user_ids: list[str]) -> PaperOut:
    """Host adds additional authors to a paper after creation."""
    paper = _load_paper_or_404(paper_id)
    role = _resolve_role(paper, actor)
    _require(role, {ActorRole.HOST})

    lab = repository.get_lab(paper["lab_id"])
    if not lab:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Lab not found")

    requested = {str(user_id) for user_id in user_ids}
    lab_user_ids = set(repository.list_lab_user_ids(paper["lab_id"]))
    existing_authors = repository.list_paper_author_ids(paper_id)

    reviewer_user_ids = {
        reviewer["user_id"]
        for reviewer in repository.list_paper_reviewers(paper_id)
    }

    if requested & reviewer_user_ids:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "A reviewer of this paper cannot be added as an author",
        )

    eligible = [
        uid
        for uid in requested
        if uid in lab_user_ids and uid != lab["host_id"] and uid not in existing_authors
    ]
    if not eligible:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "No eligible users to add (must be lab members, not the host, and not already authors)",
        )

    repository.insert_paper_authors(paper_id, eligible)

    title = paper.get("title") or paper_id
    email_message = build_message(
        f"You have been added as an author for '{title}'.",
        _notification_context(
            paper,
            dashboard_url=paper_dashboard_url(paper_id),
        ),
        extra_blocks=[
            "You now have author access to this paper in Team13.",
        ],
    )
    notifications.notify_many(
        eligible,
        type_="author_added",
        subject=f"You have been added as an author of '{title}'",
        message=(
            f"The host added you as an author of '{title}'. You now have "
            f"author-level access to the paper."
        ),
        send_mail=True,
        email_message=email_message,
    )

    activity.log(
        paper_id=paper_id,
        lab_id=paper["lab_id"],
        actor_id=str(actor.id),
        event_type=activity.EVT_AUTHORS_ADDED,
        payload={"user_ids": eligible},
    )

    return _build_paper(repository.get_paper(paper_id) or paper)


def remove_author(paper_id: str, author_id: str, actor: User) -> PaperOut:
    """Host removes an existing author from the paper."""
    paper = _load_paper_or_404(paper_id)
    role = _resolve_role(paper, actor)
    _require(role, {ActorRole.HOST})

    lab = repository.get_lab(paper["lab_id"])
    if not lab:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Lab not found")

    # The host is implicitly an author and cannot be removed via this endpoint.
    if author_id == lab["host_id"]:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "The host cannot be removed as an author",
        )

    if author_id not in repository.list_paper_author_ids(paper_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Author not found on this paper")

    repository.delete_paper_author(paper_id, author_id)

    title = paper.get("title") or paper_id
    notifications.notify(
        author_id,
        type_="author_removed",
        subject=f"You were removed as an author of '{title}'",
        message=(
            f"The host removed you as an author of '{title}'. You no longer "
            f"have author-level access to this paper."
        ),
        send_mail=True,
        email_message=build_message(
            f"You have been removed as an author of '{title}'.",
            _notification_context(
                paper,
                dashboard_url=paper_dashboard_url(paper_id),
            ),
        ),
    )

    activity.log(
        paper_id=paper_id,
        lab_id=paper["lab_id"],
        actor_id=str(actor.id),
        event_type=activity.EVT_AUTHOR_REMOVED,
        payload={"user_id": author_id},
    )

    return _build_paper(repository.get_paper(paper_id) or paper)


def assign_reviewers(
    paper_id: str,
    actor: User,
    *,
    user_ids: list[str],
    deadline: date,
    response_deadline: date | None = None,
    paper_deadline: date | None = None,
) -> PaperOut:
    paper = _load_paper_or_404(paper_id)
    role = _resolve_role(paper, actor)
    _require(role, {ActorRole.HOST})

    current_status = _parse_status(paper["status"])
    if current_status not in (
        PaperStatus.WAITING_FOR_REVIEW,
        PaperStatus.REVIEW_IN_PROGRESS,
    ):
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Reviewers can only be assigned while the paper is waiting for review or already in review",
        )

    lab = repository.get_lab(paper["lab_id"])
    if not lab:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Lab not found")

    excluded = {lab["host_id"]}
    excluded.update(repository.list_paper_author_ids(paper_id))
    filtered = [uid for uid in {str(u) for u in user_ids} if uid not in excluded]

    if not filtered:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "No eligible reviewers (host and authors are excluded)",
        )

    repository.insert_paper_reviewers(
        paper_id, filtered, deadline=deadline, round_=int(paper.get("round") or 1)
    )
    _recalculate_global_deadline(paper_id, int(paper["round"]))

    # Check existing paper_deadline if not provided in this call
    if paper_deadline is None:
        existing_meta = repository.get_meta(paper_id)
        _existing_pd = _parse_date(existing_meta.get("paper_deadline"))
        if _existing_pd and deadline > _existing_pd:
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                f"Review deadline ({deadline}) cannot be later than the paper deadline ({_existing_pd})",
            )

    meta_fields: dict[str, Any] = {"global_deadline": deadline.isoformat()}
    if response_deadline:
        meta_fields["response_deadline"] = response_deadline.isoformat()
    if paper_deadline:
        meta_fields["paper_deadline"] = paper_deadline.isoformat()
    repository.update_meta(paper_id, **meta_fields)

    assignment_email = build_message(
        f"You have been assigned to review '{paper.get('title') or paper_id}'.",
        _notification_context(
            paper,
            meta=meta_fields,
            lab=lab,
            dashboard_url=reviewer_dashboard_url(),
            review_deadline=deadline,
            response_deadline=response_deadline,
            paper_deadline=paper_deadline,
        ),
        extra_blocks=[
            "Please review the paper in Overleaf and submit your feedback before the review deadline.",
        ],
    )
    notifications.notify_many(
        filtered,
        type_="reviewer_assigned",
        subject=f"Review assignment: '{paper.get('title') or paper_id}'",
        message=f"You have been assigned as a reviewer for '{paper.get('title') or paper_id}'.",
        send_mail=True,
        email_message=assignment_email,
    )

    activity.log(
        paper_id=paper_id,
        lab_id=paper["lab_id"],
        actor_id=str(actor.id),
        event_type=activity.EVT_REVIEWERS_ASSIGNED,
        payload={
            "reviewer_ids": filtered,
            "deadline": deadline.isoformat(),
            **({"response_deadline": response_deadline.isoformat()} if response_deadline else {}),
        },
    )

    return _build_paper(repository.get_paper(paper_id) or paper)


def start_review(paper_id: str, actor: User) -> PaperOut:
    """Mark the paper as ready and begin the human review phase."""
    paper = _load_paper_or_404(paper_id)
    role = _resolve_role(paper, actor)
    _require(role, {ActorRole.HOST, ActorRole.AUTHOR})

    if _parse_status(paper["status"]) != PaperStatus.WAITING_FOR_REVIEW:
        raise HTTPException(status.HTTP_409_CONFLICT, "Paper is not waiting for review")

    meta = repository.get_meta(paper_id)
    if not meta.get("paper_type") and not paper.get("paper_type"):
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Set the paper type before marking the paper as ready",
        )

    try:
        repository.transition_paper_status(
            paper_id, PaperStatus.WAITING_FOR_REVIEW, PaperStatus.REVIEW_IN_PROGRESS
        )
    except ConflictError as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, str(exc))

    activity.log(
        paper_id=paper_id,
        lab_id=paper["lab_id"],
        actor_id=str(actor.id),
        event_type="review_started",
        payload={"actor_role": role.value},
    )

    return _build_paper(repository.get_paper(paper_id) or paper)


def remove_reviewer(paper_id: str, reviewer_id: str, actor: User) -> PaperOut:
    """Host removes a reviewer from the paper. If this leaves the paper
    with no completed-and-no-pending reviewers, status drops back to
    WAITING_FOR_REVIEW so the host can reassign."""
    paper = _load_paper_or_404(paper_id)
    role = _resolve_role(paper, actor)
    _require(role, {ActorRole.HOST})

    reviewer = repository.get_reviewer_row(reviewer_id)
    if not reviewer or reviewer.get("paper_id") != paper_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Reviewer not found on this paper")

    user_id = reviewer["user_id"]
    repository.delete_reviewer(reviewer_id)
    _recalculate_global_deadline(paper_id, int(paper["round"]))

    activity.log(
        paper_id=paper_id,
        lab_id=paper["lab_id"],
        actor_id=str(actor.id),
        event_type=activity.EVT_REVIEWER_REQUEST_RESOLVED,
        payload={"removed_reviewer_id": reviewer_id, "user_id": user_id},
    )

    notifications.notify(
        user_id,
        type_="reviewer_removed",
        subject="You were removed from a paper review",
        message=f"The host removed you from '{paper.get('title') or paper_id}'.",
        send_mail=True,
        email_message=build_message(
            f"Your reviewer assignment for '{paper.get('title') or paper_id}' was removed.",
            _notification_context(
                paper,
                dashboard_url=reviewer_dashboard_url(),
            ),
        ),
    )

    _settle_review_phase(
        paper_id=paper_id,
        lab_id=paper["lab_id"],
        round_=int(paper["round"]),
        current_status=paper["status"],
    )

    return _build_paper(repository.get_paper(paper_id))  # type: ignore[arg-type]


def set_deadline(
    paper_id: str,
    actor: User,
    *,
    deadline: date,
    reviewer_id: str | None = None,
) -> PaperOut:
    paper = _load_paper_or_404(paper_id)
    role = _resolve_role(paper, actor)
    _require(role, {ActorRole.HOST})

    if reviewer_id:
        repository.update_reviewer_deadline(reviewer_id, deadline)
        _recalculate_global_deadline(paper_id, int(paper["round"]))
    else:
        repository.update_meta(paper_id, global_deadline=deadline.isoformat())

    activity.log(
        paper_id=paper_id,
        lab_id=paper["lab_id"],
        actor_id=str(actor.id),
        event_type=activity.EVT_DEADLINE_UPDATED,
        payload={"deadline": deadline.isoformat(), "reviewer_id": reviewer_id},
    )
    title = paper.get("title") or paper_id
    if reviewer_id:
        reviewer = repository.get_reviewer_row(reviewer_id)
        if reviewer:
            notifications.notify(
                reviewer["user_id"],
                type_="deadline_updated",
                subject=f"Review deadline updated: '{title}'",
                message=f"The review deadline for '{title}' is now {deadline.isoformat()}.",
                send_mail=True,
                email_message=build_message(
                    f"The review deadline for '{title}' has been updated.",
                    _notification_context(
                        paper,
                        dashboard_url=reviewer_dashboard_url(),
                        review_deadline=deadline,
                    ),
                ),
            )
    else:
        reviewer_rows = repository.list_paper_reviewers(paper_id, round_=int(paper["round"]))
        active_reviewers = [
            row
            for row in reviewer_rows
            if row.get("status") in {ReviewerStatus.PENDING.value, ReviewerStatus.RESCHEDULED.value}
        ]
        if active_reviewers:
            email_message = build_message(
                f"The review deadline for '{title}' has been updated.",
                _notification_context(
                    paper,
                    dashboard_url=reviewer_dashboard_url(),
                    review_deadline=deadline,
                ),
            )
            for reviewer_row in active_reviewers:
                reviewer_user = reviewer_row.get("users") or {}
                notifications.notify(
                    reviewer_row["user_id"],
                    type_="deadline_updated",
                    subject=f"Review deadline updated: '{title}'",
                    message=f"The review deadline for '{title}' is now {deadline.isoformat()}.",
                    send_mail=True,
                    user_email=reviewer_user.get("email"),
                    email_message=email_message,
                )
    return _build_paper(repository.get_paper(paper_id) or paper)


def _recalculate_global_deadline(paper_id: str, round_: int) -> None:
    """Set global_deadline to the latest deadline of active (PENDING/RESCHEDULED) reviewers.

    Hosts see this value — the latest date is the overall bound for the review round.
    """
    reviewers = repository.list_paper_reviewers(paper_id, round_=round_)
    active_statuses = {ReviewerStatus.PENDING.value, ReviewerStatus.RESCHEDULED.value}
    deadlines = [
        r["deadline"]
        for r in reviewers
        if r.get("status") in active_statuses and r.get("deadline")
    ]
    if deadlines:
        repository.update_meta(paper_id, global_deadline=max(deadlines))


def _reviewer_counts_are_complete(paper_id: str, round_: int) -> tuple[bool, bool]:
    counts = repository.count_reviewers_by_status(paper_id, round_)
    pending = counts.get(ReviewerStatus.PENDING.value, 0) + counts.get(
        ReviewerStatus.RESCHEDULED.value, 0
    )
    completed = counts.get(ReviewerStatus.COMPLETED.value, 0)
    declined = counts.get(ReviewerStatus.DECLINED.value, 0)
    no_active_reviewers = completed == 0 and pending == 0
    all_reviewers_completed = completed > 0 and pending == 0 and declined == 0
    return all_reviewers_completed, no_active_reviewers


def _advance_to_rate_reviewers_if_ready(
    paper_id: str,
    lab_id: str,
    round_: int,
    current_status: str,
) -> bool:
    """Once every reviewer has COMPLETED, move the paper into RATE_REVIEWERS."""
    if _parse_status(current_status) != PaperStatus.REVIEW_IN_PROGRESS:
        return False
    reviewers_done, no_active_reviewers = _reviewer_counts_are_complete(paper_id, round_)
    if no_active_reviewers or not reviewers_done:
        return False

    try:
        repository.transition_paper_status(
            paper_id, PaperStatus.REVIEW_IN_PROGRESS, PaperStatus.RATE_REVIEWERS
        )
        activity.log(
            paper_id=paper_id,
            lab_id=lab_id,
            actor_id=None,
            event_type=activity.EVT_STATUS_CHANGED,
            payload={"to": PaperStatus.RATE_REVIEWERS.value},
        )
        author_ids = list(repository.list_paper_author_ids(paper_id))
        paper_now = repository.get_paper(paper_id) or {}
        title = paper_now.get("title") or paper_id
        notifications.notify_many(
            author_ids,
            type_="rate_reviewers_ready",
            subject=f"Rate reviewers: '{title}'",
            message=(
                f"Reviewer reviews are complete for '{title}'. "
                f"Please rate each reviewer to start format and reference checks."
            ),
            send_mail=True,
            email_message=build_message(
                (
                    f"Reviewer reviews are complete for '{title}'. "
                    f"Please rate each reviewer to start format and reference checks."
                ),
                _notification_context(
                    paper_now,
                    dashboard_url=paper_dashboard_url(paper_id),
                ),
            ),
        )
        return True
    except ConflictError:
        return False


def _settle_review_phase(paper_id: str, lab_id: str, round_: int, current_status: str) -> None:
    """After a reviewer mutation, decide whether the paper advances,
    reverts, or stays put.

    Reviewer states:
      - PENDING / RESCHEDULED  : still working on the review
      - COMPLETED              : delivered the review
      - DECLINED               : opted out (host must unassign or replace)

    Rules (applied only while paper is REVIEW_IN_PROGRESS):
      - If any PENDING or RESCHEDULED remain → stay (still in progress).
      - If at least one DECLINED remains → stay (host must unassign it
        or add a replacement before the paper can advance).
      - If everyone has COMPLETED (≥1 reviewer, no others) → advance to RATE_REVIEWERS.
      - If no PENDING / COMPLETED (only declined or empty) → revert to
        WAITING_FOR_REVIEW so the host can reassign.
    """
    if _parse_status(current_status) != PaperStatus.REVIEW_IN_PROGRESS:
        return
    counts = repository.count_reviewers_by_status(paper_id, round_)
    pending = counts.get(ReviewerStatus.PENDING.value, 0) + counts.get(
        ReviewerStatus.RESCHEDULED.value, 0
    )
    completed = counts.get(ReviewerStatus.COMPLETED.value, 0)
    declined = counts.get(ReviewerStatus.DECLINED.value, 0)

    if pending > 0:
        return  # still waiting on reviews

    # No reviewers contributing or in progress → reset for reassignment.
    if completed == 0:
        try:
            repository.transition_paper_status(
                paper_id, PaperStatus.REVIEW_IN_PROGRESS, PaperStatus.WAITING_FOR_REVIEW
            )
            activity.log(
                paper_id=paper_id,
                lab_id=lab_id,
                actor_id=None,
                event_type=activity.EVT_STATUS_CHANGED,
                payload={
                    "to": PaperStatus.WAITING_FOR_REVIEW.value,
                    "reason": "no_active_reviewers",
                },
            )
            lab = repository.get_lab(lab_id)
            if lab and lab.get("host_id"):
                paper_now = repository.get_paper(paper_id) or {}
                title = paper_now.get("title") or paper_id
                notifications.notify(
                    lab["host_id"],
                    type_="reviewers_exhausted",
                    subject="No active reviewers — please reassign",
                    message=(
                        f"All reviewers for '{title}' have declined or been "
                        f"removed. Please assign new reviewers."
                    ),
                    send_mail=True,
                    email_message=build_message(
                        f"All reviewers for '{title}' have declined or been removed.",
                        _notification_context(
                            paper_now,
                            lab=lab,
                            dashboard_url=paper_dashboard_url(paper_id),
                        ),
                        extra_blocks=[
                            "Please assign new reviewers before this paper can move forward.",
                        ],
                    ),
                )
        except ConflictError:
            pass
        return

    # At this point completed ≥ 1 and pending = 0. If any declined rows
    # remain, the host hasn't fully resolved the line-up yet.
    if declined > 0:
        return  # await host action: unassign declined or add replacement

    # Every reviewer in the round is COMPLETED.
    _advance_to_rate_reviewers_if_ready(paper_id, lab_id, round_, current_status)


def complete_review(reviewer_id: str, actor: User) -> PaperOut:
    reviewer = repository.get_reviewer_row(reviewer_id)
    if not reviewer:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Reviewer assignment not found")

    if reviewer["user_id"] != str(actor.id):
        raise HTTPException(
            status.HTTP_403_FORBIDDEN, "You can only complete your own reviews"
        )

    paper = reviewer["papers"]
    paper_id = paper["id"]

    try:
        repository.update_reviewer_status_conditional(
            reviewer_id,
            expected=ReviewerStatus.PENDING,
            target=ReviewerStatus.COMPLETED,
            completed_at=datetime.utcnow(),
        )
    except ConflictError:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "This review has already been completed or declined"
        )

    activity.log(
        paper_id=paper_id,
        lab_id=paper["lab_id"],
        actor_id=str(actor.id),
        event_type=activity.EVT_REVIEWER_COMPLETED,
        payload={"reviewer_id": reviewer_id},
    )

    _settle_review_phase(
        paper_id=paper_id,
        lab_id=paper["lab_id"],
        round_=int(paper["round"]),
        current_status=paper["status"],
    )

    return _build_paper(repository.get_paper(paper_id))  # type: ignore[arg-type]


def submit_decline(reviewer_id: str, actor: User, *, reason: str) -> PaperOut:
    return _submit_request(
        reviewer_id, actor, type_=ReviewerRequestType.DECLINE, reason=reason, requested_date=None
    )


def submit_reschedule(
    reviewer_id: str, actor: User, *, reason: str, requested_date: date
) -> PaperOut:
    return _submit_request(
        reviewer_id,
        actor,
        type_=ReviewerRequestType.RESCHEDULE,
        reason=reason,
        requested_date=requested_date,
    )


def _submit_request(
    reviewer_id: str,
    actor: User,
    *,
    type_: ReviewerRequestType,
    reason: str,
    requested_date: date | None,
) -> PaperOut:
    reviewer = repository.get_reviewer_row(reviewer_id)
    if not reviewer:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Reviewer assignment not found")
    if reviewer["user_id"] != str(actor.id):
        raise HTTPException(
            status.HTTP_403_FORBIDDEN, "You can only submit requests for your own reviews"
        )
    if reviewer["status"] != ReviewerStatus.PENDING.value:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Cannot submit a request — review is already completed or declined",
        )

    if type_ == ReviewerRequestType.RESCHEDULE and requested_date is not None:
        own_deadline = _parse_date(reviewer.get("deadline"))
        if own_deadline and requested_date <= own_deadline:
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                "Requested deadline must be later than your current deadline",
            )

    existing = repository.list_pending_request_for_reviewer(reviewer_id)
    if existing:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "You already have a pending request for this review",
        )

    repository.insert_reviewer_request(
        reviewer_id=reviewer_id, type_=type_, reason=reason, requested_date=requested_date
    )

    paper = reviewer["papers"]
    lab_id = paper["lab_id"]
    lab = repository.get_lab(lab_id)
    if lab:
        reviewer_user = reviewer.get("users") or {}
        reviewer_name = reviewer_user.get("display_name") or reviewer_user.get("email") or "A reviewer"
        reviewer_email = reviewer_user.get("email")
        paper_title = paper.get("title") or paper["id"]
        original_deadline = reviewer.get("deadline") or "not set"
        kind = type_.value.lower()

        lines = [
            f"{reviewer_name} submitted a {kind} request.",
            "",
            f"Paper: {paper_title}",
        ]
        if reviewer_email:
            lines.append(f"Reviewer: {reviewer_name} <{reviewer_email}>")
        lines.append(f"Current deadline: {original_deadline}")
        if type_ == ReviewerRequestType.RESCHEDULE and requested_date is not None:
            lines.append(f"Requested new deadline: {requested_date.isoformat()}")
        lines.extend(["", "Reason:", reason])

        email_blocks = [
            "\n".join(lines),
            "\n".join(
                _notification_context(
                    paper,
                    lab=lab,
                    dashboard_url=paper_dashboard_url(str(paper['id'])),
                    review_deadline=_parse_date(reviewer.get("deadline")),
                    response_deadline=_parse_date((repository.get_meta(str(paper["id"])) or {}).get("response_deadline")),
                    paper_deadline=_parse_date((repository.get_meta(str(paper["id"])) or {}).get("paper_deadline")),
                )
            ),
        ]
        notifications.notify(
            lab["host_id"],
            type_="reviewer_request",
            subject=f"{kind.capitalize()} request from {reviewer_name} for '{paper_title}'",
            message="\n".join(lines),
            send_mail=True,
            email_message="\n\n".join(block for block in email_blocks if block),
        )

    event = (
        activity.EVT_REVIEWER_DECLINED
        if type_ == ReviewerRequestType.DECLINE
        else activity.EVT_REVIEWER_RESCHEDULED
    )
    activity.log(
        paper_id=paper["id"],
        lab_id=lab_id,
        actor_id=str(actor.id),
        event_type=event,
        payload={"reviewer_id": reviewer_id, "reason": reason, "requested_date": (requested_date.isoformat() if requested_date else None)},
    )

    return _build_paper(repository.get_paper(paper["id"]))  # type: ignore[arg-type]


def resolve_request(
    paper_id: str,
    request_id: str,
    actor: User,
    *,
    decision: str,
    new_deadline: date | None,
) -> PaperOut:
    paper = _load_paper_or_404(paper_id)
    role = _resolve_role(paper, actor)
    _require(role, {ActorRole.HOST})

    request_row = repository.get_request(request_id)
    if not request_row or request_row["status"] != ReviewerRequestStatus.PENDING.value:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Pending request not found")

    target = (
        ReviewerRequestStatus.APPROVED if decision == "APPROVE" else ReviewerRequestStatus.REJECTED
    )

    try:
        repository.resolve_request_conditional(request_id, target)
    except ConflictError as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, str(exc))

    reviewer_id = request_row["reviewer_id"]
    type_ = ReviewerRequestType(request_row["type"])

    if target == ReviewerRequestStatus.APPROVED:
        if type_ == ReviewerRequestType.DECLINE:
            try:
                repository.update_reviewer_status_conditional(
                    reviewer_id,
                    expected=ReviewerStatus.PENDING,
                    target=ReviewerStatus.DECLINED,
                    reason_text=request_row.get("reason"),
                )
            except ConflictError:
                pass
            _recalculate_global_deadline(paper_id, int(paper["round"]))
        elif type_ == ReviewerRequestType.RESCHEDULE:
            chosen = new_deadline or _parse_date(request_row.get("requested_date"))
            if not chosen:
                raise HTTPException(
                    status.HTTP_400_BAD_REQUEST,
                    "new_deadline is required when approving a reschedule",
                )
            # Enforce: rescheduled date must not exceed paper deadline
            _meta = repository.get_meta(paper_id)
            _pd = _parse_date(_meta.get("paper_deadline"))
            if _pd and chosen > _pd:
                raise HTTPException(
                    status.HTTP_400_BAD_REQUEST,
                    f"Rescheduled deadline ({chosen}) cannot be later than the paper deadline ({_pd})",
                )

            reviewer_row = repository.get_reviewer_row(reviewer_id)
            own_deadline = _parse_date((reviewer_row or {}).get("deadline"))
            if own_deadline and chosen <= own_deadline:
                raise HTTPException(
                    status.HTTP_400_BAD_REQUEST,
                    "Approved deadline must be later than the reviewer's current deadline",
                )

            repository.update_reviewer_deadline(reviewer_id, chosen)
            _recalculate_global_deadline(paper_id, int(paper["round"]))

    activity.log(
        paper_id=paper_id,
        lab_id=paper["lab_id"],
        actor_id=str(actor.id),
        event_type=activity.EVT_REVIEWER_REQUEST_RESOLVED,
        payload={"request_id": request_id, "decision": decision, "type": type_.value},
    )

    _settle_review_phase(
        paper_id=paper_id,
        lab_id=paper["lab_id"],
        round_=int(paper["round"]),
        current_status=paper["status"],
    )

    # Notify reviewer of the decision
    reviewer = repository.get_reviewer_row(reviewer_id)
    if reviewer:
        notifications.notify(
            reviewer["user_id"],
            type_="reviewer_request_resolved",
            subject=f"Your {type_.value.lower()} request was {decision.lower()}d",
            message=(
                f"Your {type_.value.lower()} request was {decision.lower()}d "
                f"for '{paper.get('title') or paper_id}'."
            ),
            send_mail=True,
            email_message=build_message(
                f"Your {type_.value.lower()} request was {decision.lower()}d for '{paper.get('title') or paper_id}'.",
                _notification_context(
                    paper,
                    dashboard_url=reviewer_dashboard_url(),
                    review_deadline=_parse_date((reviewer or {}).get("deadline")),
                ),
            ),
        )

    return _build_paper(repository.get_paper(paper_id))  # type: ignore[arg-type]


def submit_ratings(
    paper_id: str, actor: User, *, ratings: list[RatingItem]
) -> PaperOut:
    paper = _load_paper_or_404(paper_id)
    role = _resolve_role(paper, actor)
    _require(role, {ActorRole.AUTHOR, ActorRole.HOST})

    if _parse_status(paper["status"]) != PaperStatus.RATE_REVIEWERS:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Ratings can only be submitted while the paper is in RATE_REVIEWERS",
        )

    reviewer_rows = {
        r["id"]: r
        for r in repository.list_paper_reviewers(paper_id, round_=int(paper["round"]))
        if r["status"] == ReviewerStatus.COMPLETED.value
    }
    for item in ratings:
        if str(item.reviewer_id) not in reviewer_rows:
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                f"Reviewer {item.reviewer_id} is not a completed reviewer for this paper",
            )

    from app.score import service as score_service

    for item in ratings:
        average_rating = int(
            round(
                (item.quality_score + item.quantity_score + item.timeliness_score) / 3
            )
        )
        repository.upsert_rating(
            paper_id=paper_id,
            reviewer_id=str(item.reviewer_id),
            rater_id=str(actor.id),
            rating=average_rating,
            reason_text=item.reason_text,
            round_=int(paper["round"]),
        )
        reviewer_row = reviewer_rows[str(item.reviewer_id)]
        score_service.sync_rating_to_score(
            lab_id=str(paper["lab_id"]),
            paper_id=paper_id,
            reviewer_id=str(item.reviewer_id),
            reviewer_user_id=str(reviewer_row["user_id"]),
            rater_id=str(actor.id),
            quality_score=item.quality_score,
            quantity_score=item.quantity_score,
            timeliness_score=item.timeliness_score,
            reason=item.reason_text,
            round_=int(paper["round"]),
        )

    activity.log(
        paper_id=paper_id,
        lab_id=paper["lab_id"],
        actor_id=str(actor.id),
        event_type=activity.EVT_RATINGS_SUBMITTED,
        payload={"count": len(ratings)},
    )

    completed_reviewer_ids = {rid for rid in reviewer_rows.keys()}
    if _all_authors_have_rated(paper_id, int(paper["round"]), completed_reviewer_ids):
        try:
            repository.transition_paper_status(
                paper_id, PaperStatus.RATE_REVIEWERS, PaperStatus.CITATION_CHECK
            )
            activity.log(
                paper_id=paper_id,
                lab_id=paper["lab_id"],
                actor_id=None,
                event_type=activity.EVT_STATUS_CHANGED,
                payload={"to": PaperStatus.CITATION_CHECK.value},
            )
            paper_now = repository.get_paper(paper_id) or {}
            title = paper_now.get("title") or paper_id
            author_ids = list(repository.list_paper_author_ids(paper_id))
            notifications.notify_many(
                author_ids,
                type_="citation_check_started",
                subject=f"Format and reference checks started: '{title}'",
                message=f"Reviewer ratings are complete for '{title}'. Format and reference checks are now running.",
                send_mail=True,
                email_message=build_message(
                    f"Reviewer ratings are complete for '{title}'. Format and reference checks are now running.",
                    _notification_context(
                        paper_now,
                        dashboard_url=paper_dashboard_url(paper_id),
                    ),
                ),
            )
            _spawn_async(lambda: _run_citation_then_review(paper_id))
        except ConflictError:
            pass

    return _build_paper(repository.get_paper(paper_id))  # type: ignore[arg-type]


def _all_authors_have_rated(
    paper_id: str, round_: int, completed_reviewer_ids: set[str]
) -> bool:
    if not completed_reviewer_ids:
        return False
    author_ids = repository.list_paper_author_ids(paper_id)
    if not author_ids:
        # No matched authors → host alone may rate; advance once any
        # rating exists per completed reviewer.
        ratings = repository.list_ratings_for_paper(paper_id, round_)
        rated_reviewers = {r["reviewer_id"] for r in ratings}
        return completed_reviewer_ids.issubset(rated_reviewers)

    ratings = repository.list_ratings_for_paper(paper_id, round_)
    by_rater: dict[str, set[str]] = {}
    for r in ratings:
        by_rater.setdefault(r["rater_id"], set()).add(r["reviewer_id"])
    for author_id in author_ids:
        if not completed_reviewer_ids.issubset(by_rater.get(author_id, set())):
            return False
    return True


def retry_format_reference_check(paper_id: str, actor: User) -> PaperOut:
    """Re-run format + reference checks. Available from any stage."""
    paper = _load_paper_or_404(paper_id)
    role = _resolve_role(paper, actor)
    _require(role, {ActorRole.HOST, ActorRole.AUTHOR})

    _spawn_async(lambda: _run_checks_only(paper_id, paper))
    return _build_paper(repository.get_paper(paper_id) or paper)


async def _run_checks_only(paper_id: str, paper: dict) -> None:
    """Re-run format + reference checks without touching paper status."""
    lab_id = paper["lab_id"]
    _run_format_and_reference_checks(paper_id, paper)
    activity.log(
        paper_id=paper_id,
        lab_id=lab_id,
        actor_id=None,
        event_type=activity.EVT_CITATION_CHECK_DONE,
        payload={"detail": "re-run"},
    )


def run_citation_check(paper_id: str, actor: User) -> PaperOut:
    """Manually trigger citation check while the paper is in CITATION_CHECK."""
    paper = _load_paper_or_404(paper_id)
    role = _resolve_role(paper, actor)
    _require(role, {ActorRole.HOST, ActorRole.AUTHOR})

    if _parse_status(paper["status"]) != PaperStatus.CITATION_CHECK:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Citation check can only be triggered while status is CITATION_CHECK",
        )

    repository.update_meta(paper_id, citation_checked=True)
    _advance_to_ai_review_after_checks(paper_id, paper["lab_id"])
    activity.log(
        paper_id=paper_id,
        lab_id=paper["lab_id"],
        actor_id=str(actor.id),
        event_type=activity.EVT_CITATION_CHECK_DONE,
        payload={"detail": "manual check"},
    )
    return _build_paper(repository.get_paper(paper_id))  # type: ignore[arg-type]


def run_format_check(paper_id: str, actor: User) -> PaperOut:
    """Manually mark format check complete while the paper is in CITATION_CHECK."""
    paper = _load_paper_or_404(paper_id)
    role = _resolve_role(paper, actor)
    _require(role, {ActorRole.HOST, ActorRole.AUTHOR})

    if _parse_status(paper["status"]) != PaperStatus.CITATION_CHECK:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Format check can only be triggered while status is CITATION_CHECK",
        )

    meta = repository.get_meta(paper_id)
    checklist_state = dict(meta.get("checklist_state") or {})
    checklist_state["format_checked"] = True
    repository.update_meta(paper_id, checklist_state=checklist_state)
    _advance_to_ai_review_after_checks(paper_id, paper["lab_id"])
    activity.log(
        paper_id=paper_id,
        lab_id=paper["lab_id"],
        actor_id=str(actor.id),
        event_type="format_check.done",
        payload={"detail": "manual check"},
    )
    return _build_paper(repository.get_paper(paper_id))  # type: ignore[arg-type]


def _advance_to_ai_review_after_checks(paper_id: str, lab_id: str) -> bool:
    paper = repository.get_paper(paper_id)
    if not paper or _parse_status(paper["status"]) != PaperStatus.CITATION_CHECK:
        return False

    meta = repository.get_meta(paper_id)
    checklist_state = dict(meta.get("checklist_state") or {})
    format_checked = bool(meta.get("format_checked") or checklist_state.get("format_checked"))
    citation_checked = bool(meta.get("citation_checked"))
    if not (format_checked and citation_checked):
        return False

    try:
        repository.transition_paper_status(
            paper_id, PaperStatus.CITATION_CHECK, PaperStatus.AI_REVIEW
        )
    except ConflictError:
        return False

    activity.log(
        paper_id=paper_id,
        lab_id=lab_id,
        actor_id=None,
        event_type=activity.EVT_STATUS_CHANGED,
        payload={"to": PaperStatus.AI_REVIEW.value},
    )
    _spawn_async(lambda: _run_ai_review_now(paper_id))
    return True


async def _run_citation_then_review(paper_id: str) -> None:
    """Run the automatic format/reference gate after human review and before AI review."""
    paper = repository.get_paper(paper_id)
    if not paper:
        return
    lab_id = paper["lab_id"]
    check_detail = "automatic check completed"
    try:
        _run_format_and_reference_checks(paper_id, paper)
    except Exception:
        logger.exception("unexpected format/reference check wrapper failure for paper %s", paper_id)
        check_detail = "automatic check failed"

    meta = repository.get_meta(paper_id)
    checklist_state = dict(meta.get("checklist_state") or {})
    checklist_state["format_checked"] = True
    repository.update_meta(
        paper_id,
        citation_checked=True,
        checklist_state=checklist_state,
    )

    activity.log(
        paper_id=paper_id,
        lab_id=lab_id,
        actor_id=None,
        event_type=activity.EVT_CITATION_CHECK_DONE,
        payload={"detail": check_detail},
    )
    _advance_to_ai_review_after_checks(paper_id, lab_id)


def _run_format_and_reference_checks(paper_id: str, paper: dict) -> None:
    """Create an AnalysisRun and run format + reference checks, storing results there."""
    import dataclasses
    import uuid as uuid_module
    from datetime import datetime, timezone

    from app.paper_analysis.database.base import get_session_factory
    from app.paper_analysis.database.models import AnalysisRun, ReviewPaper, Venue
    from app.paper_analysis.format_checker.format_checker import FormatChecker
    from app.paper_analysis.git_loader.constants import PAPER_SNAPSHOTS_DIR
    from app.paper_analysis.git_loader.git_project_loader import GitProjectLoader
    from app.paper_analysis.parser.paper_parser import PaperParser
    from app.paper_analysis.reference_checker.reference_checker import ReferenceChecker
    from app.paper_analysis.services.analysis_service import _build_venue_profile

    venue_id = paper.get("venue_id")
    created_by = paper.get("created_by")
    if not venue_id or not created_by:
        logger.info("format/reference check skipped for paper %s: no venue or created_by", paper_id)
        return

    SessionLocal = get_session_factory()
    with SessionLocal() as db:
        orm_paper = db.get(ReviewPaper, uuid_module.UUID(str(paper_id)))
        venue = db.get(Venue, int(venue_id))
        if not orm_paper or not venue:
            logger.warning("format/reference check: paper or venue not found in analysis DB for %s", paper_id)
            return

        run = AnalysisRun(
            paper_id=uuid_module.UUID(str(paper_id)),
            triggered_by=uuid_module.UUID(str(created_by)),
            status="running",
            check_type="both",
        )
        db.add(run)
        db.flush()
        db.commit()
        db.refresh(run)

        try:
            project_id = GitProjectLoader.extract_project_id(orm_paper.overleaf_url or "")
            if not project_id:
                raise ValueError("could not parse Overleaf project ID")

            cached_path = PAPER_SNAPSHOTS_DIR / str(orm_paper.id)
            load_result = GitProjectLoader().load_or_pull(
                project_id,
                cached_path=cached_path,
                main_file=orm_paper.main_tex_path or None,
            )
            if not load_result.success:
                msgs = "; ".join(i.message for i in load_result.issues)
                raise RuntimeError(f"git load failed: {msgs}")

            if not orm_paper.local_path:
                orm_paper.local_path = f"{orm_paper.id}.zip"
                db.commit()

            venue_profile = _build_venue_profile(venue)
            parse_result = PaperParser().parse(
                paper_id=str(orm_paper.id),
                project=load_result.project,
                venue_profile=venue_profile,
            )
            paper_obj = parse_result.paper

            fmt_report = FormatChecker().run_check(paper_obj, venue_profile, load_result.project)
            ref_report = ReferenceChecker().run_check(paper_obj, venue_profile)

            run.format_report = dataclasses.asdict(fmt_report)
            run.reference_report = dataclasses.asdict(ref_report)
            run.status = "completed"
            run.stage = "completed"
            run.completed_at = datetime.now(timezone.utc)
            db.commit()

        except Exception as exc:
            logger.exception("format/reference check failed for paper %s", paper_id)
            run.status = "failed"
            run.stage = "failed"
            run.completed_at = datetime.now(timezone.utc)
            db.commit()


def _get_latest_analysis_run_results(paper_id: str) -> dict | None:
    """Return the latest completed AnalysisRun's reports for a paper, or None."""
    import uuid as uuid_module

    from app.paper_analysis.database.base import get_session_factory
    from app.paper_analysis.database.models import AnalysisRun
    from sqlalchemy import desc

    try:
        SessionLocal = get_session_factory()
        with SessionLocal() as db:
            run = (
                db.query(AnalysisRun)
                .filter(
                    AnalysisRun.paper_id == uuid_module.UUID(str(paper_id)),
                    AnalysisRun.status.in_(["completed", "failed"]),
                )
                .order_by(desc(AnalysisRun.triggered_at))
                .first()
            )
            if not run:
                return None
            return {
                "run_id": run.id,
                "status": run.status,
                "format": run.format_report,
                "reference": run.reference_report,
            }
    except Exception:
        return None


def _extract_ai_scores(
    response: Any, paper_id: str
) -> list[dict[str, Any]]:
    """Pull reviewerScores out of the AI service response and match each
    entry to a paper_reviewers row by display_name (best-effort).

    Returns one dict per parsed entry with the activity-payload fields
    plus an internal ``_reviewer_id`` (paper_reviewers row id) when matched.
    """
    if not isinstance(response, dict):
        return []
    agent = response.get("agentResult")
    if not isinstance(agent, dict):
        return []
    raw_scores = agent.get("reviewerScores")
    if not isinstance(raw_scores, list) or not raw_scores:
        return []

    reviewer_rows = repository.list_paper_reviewers(paper_id)
    by_name: dict[str, dict[str, Any]] = {}
    for row in reviewer_rows:
        user = row.get("users") or {}
        name = (user.get("display_name") or "").strip().lower()
        if name and user.get("id") and row.get("id"):
            by_name[name] = {
                "user_id": user["id"],
                "reviewer_id": row["id"],
            }

    def _clamp(value: Any) -> int | None:
        try:
            n = int(round(float(value)))
        except (TypeError, ValueError):
            return None
        return max(1, min(5, n))

    entries: list[dict[str, Any]] = []
    for raw in raw_scores:
        if not isinstance(raw, dict):
            continue
        author = str(raw.get("author") or "").strip()
        if not author:
            continue
        try:
            score = float(raw.get("score"))
        except (TypeError, ValueError):
            continue
        match = by_name.get(author.lower())
        clamped = _clamp(score)
        entry: dict[str, Any] = {
            "author": author,
            "score": score,
            "score_out_of": int(raw.get("score_out_of") or 5),
            "user_id": match["user_id"] if match else None,
            "_reviewer_id": match["reviewer_id"] if match else None,
            "_clamped": clamped,
            "rationale": raw.get("rationale") or None,
        }
        for axis in ("quality_score", "quantity_score", "timeliness_score"):
            axis_val = _clamp(raw.get(axis)) if raw.get(axis) is not None else clamped
            if axis_val is not None:
                entry[axis] = axis_val
        entries.append(entry)
    return entries


def _public_score_entry(entry: dict[str, Any]) -> dict[str, Any]:
    return {k: v for k, v in entry.items() if not k.startswith("_")}


def _persist_ai_scores(
    entries: list[dict[str, Any]],
    *,
    paper_id: str,
    lab_id: str,
    paper_round: int,
) -> None:
    if not entries:
        return
    lab = repository.get_lab(lab_id)
    rater_id = (lab or {}).get("host_id")
    if not rater_id:
        log.warning(
            "Skipping AI score persistence for paper %s — lab has no host_id",
            paper_id,
        )
        return
    from app.score import service as score_service

    for entry in entries:
        reviewer_id = entry.get("_reviewer_id")
        user_id = entry.get("user_id")
        clamped = entry.get("_clamped")
        if not reviewer_id or not user_id or clamped is None:
            continue
        try:
            score_service.sync_rating_to_score(
                lab_id=lab_id,
                paper_id=paper_id,
                reviewer_id=reviewer_id,
                reviewer_user_id=user_id,
                rater_id=rater_id,
                quality_score=entry.get("quality_score", clamped),
                quantity_score=entry.get("quantity_score", clamped),
                timeliness_score=entry.get("timeliness_score", clamped),
                reason=entry.get("rationale"),
                round_=paper_round,
                source="ai",
            )
        except Exception:
            log.exception(
                "Failed to persist AI score for reviewer %s on paper %s",
                reviewer_id,
                paper_id,
            )


async def _run_ai_review_now(paper_id: str) -> None:
    paper = repository.get_paper(paper_id)
    if not paper:
        return
    lab_id = paper["lab_id"]

    repository.update_meta(
        paper_id,
        ai_review_started_at=datetime.utcnow().isoformat(),
        ai_review_done_at=None,
        ai_review_error=None,
    )
    activity.log(
        paper_id=paper_id,
        lab_id=lab_id,
        actor_id=None,
        event_type=activity.EVT_AI_REVIEW_STARTED,
        payload={},
    )

    try:
        ai_response = await ai_client.run_ai_review(paper["overleaf_url"])
    except ai_client.AIServiceError as exc:
        repository.update_meta(paper_id, ai_review_error=str(exc))
        activity.log(
            paper_id=paper_id,
            lab_id=lab_id,
            actor_id=None,
            event_type=activity.EVT_AI_REVIEW_FAILED,
            payload={"error": str(exc)},
        )
        return
    except Exception as exc:
        log.exception("Unexpected AI review failure for paper %s", paper_id)
        repository.update_meta(paper_id, ai_review_error=str(exc))
        activity.log(
            paper_id=paper_id,
            lab_id=lab_id,
            actor_id=None,
            event_type=activity.EVT_AI_REVIEW_FAILED,
            payload={"error": str(exc)},
        )
        return

    repository.update_meta(
        paper_id, ai_review_done_at=datetime.utcnow().isoformat()
    )
    activity.log(
        paper_id=paper_id,
        lab_id=lab_id,
        actor_id=None,
        event_type=activity.EVT_AI_REVIEW_DONE,
        payload={},
    )

    ai_entries = _extract_ai_scores(ai_response, paper_id)
    if ai_entries:
        paper_round = int(paper.get("round") or 1)
        _persist_ai_scores(
            ai_entries,
            paper_id=paper_id,
            lab_id=lab_id,
            paper_round=paper_round,
        )
        activity.log(
            paper_id=paper_id,
            lab_id=lab_id,
            actor_id=None,
            event_type=activity.EVT_AI_REVIEW_SCORED,
            payload={
                "source": "ai",
                "scores": [_public_score_entry(e) for e in ai_entries],
                "score_out_of": 5,
            },
        )

    try:
        repository.transition_paper_status(
            paper_id, PaperStatus.AI_REVIEW, PaperStatus.AI_CHECKLIST
        )
    except ConflictError:
        return
    author_ids = list(repository.list_paper_author_ids(paper_id))
    notifications.notify_many(
        author_ids,
        type_="ai_review_done",
        subject="AI review complete — checklist ready",
        message=f"The AI review finished for '{paper.get('title') or paper_id}'. Please complete the checklist.",
        send_mail=True,
        email_message=build_message(
            f"The AI review finished for '{paper.get('title') or paper_id}'. Please complete the checklist.",
            _notification_context(
                paper,
                dashboard_url=paper_dashboard_url(paper_id),
            ),
        ),
    )


def retry_ai_review(paper_id: str, actor: User) -> PaperOut:
    paper = _load_paper_or_404(paper_id)
    role = _resolve_role(paper, actor)
    _require(role, {ActorRole.HOST, ActorRole.AUTHOR})

    _AI_REVIEW_ELIGIBLE = {
        PaperStatus.AI_REVIEW,
        PaperStatus.AI_CHECKLIST,
        PaperStatus.REVIEW_DONE,
        PaperStatus.READY_TO_SUBMIT,
    }
    current_status = _parse_status(paper["status"])
    if current_status not in _AI_REVIEW_ELIGIBLE:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "AI review can only be retried from AI_REVIEW or any later stage",
        )

    # Roll back to AI_REVIEW so _run_ai_review_now can advance it forward again
    if current_status != PaperStatus.AI_REVIEW:
        repository.update_paper_fields(paper_id, status=PaperStatus.AI_REVIEW.value)
        repository.update_meta(paper_id, ai_review_done_at=None, ai_review_error=None)

    _spawn_async(lambda: _run_ai_review_now(paper_id))
    return _build_paper(paper)


def update_checklist(
    paper_id: str,
    actor: User,
    *,
    checklist_state: dict[str, Any],
    complete: bool,
) -> PaperOut:
    paper = _load_paper_or_404(paper_id)
    role = _resolve_role(paper, actor)
    _require(role, {ActorRole.AUTHOR, ActorRole.HOST})

    if _parse_status(paper["status"]) != PaperStatus.AI_CHECKLIST:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Checklist edits are only allowed while status is AI_CHECKLIST",
        )

    repository.update_meta(paper_id, checklist_state=checklist_state)

    if complete:
        try:
            repository.transition_paper_status(
                paper_id, PaperStatus.AI_CHECKLIST, PaperStatus.REVIEW_DONE
            )
            repository.transition_paper_status(
                paper_id, PaperStatus.REVIEW_DONE, PaperStatus.READY_TO_SUBMIT
            )
        except ConflictError as exc:
            raise HTTPException(status.HTTP_409_CONFLICT, str(exc))
        activity.log(
            paper_id=paper_id,
            lab_id=paper["lab_id"],
            actor_id=str(actor.id),
            event_type=activity.EVT_CHECKLIST_COMPLETED,
            payload={},
        )
        activity.log(
            paper_id=paper_id,
            lab_id=paper["lab_id"],
            actor_id=str(actor.id),
            event_type=activity.EVT_PAPER_READY,
            payload={},
        )

        # Email both authors AND host that the paper is ready to submit.
        title = paper.get("title") or paper_id
        recipient_ids = list(repository.list_paper_author_ids(paper_id))
        lab = repository.get_lab(paper["lab_id"])
        if lab and lab.get("host_id"):
            recipient_ids.append(lab["host_id"])
        notifications.notify_many(
            recipient_ids,
            type_="paper_ready_to_submit",
            subject=f"'{title}' is ready to submit",
            message=(
                f"All review steps are complete for '{title}'. "
                f"The paper is now ready to submit."
            ),
            send_mail=True,
            email_message=build_message(
                f"All review steps are complete for '{title}'. The paper is now ready to submit.",
                _notification_context(
                    paper,
                    dashboard_url=paper_dashboard_url(paper_id),
                ),
            ),
        )

    return _build_paper(repository.get_paper(paper_id))  # type: ignore[arg-type]


def notify_reviewers(
    paper_id: str,
    actor: User,
    *,
    user_ids: list[str],
    message: str | None,
) -> None:
    paper = _load_paper_or_404(paper_id)
    role = _resolve_role(paper, actor)
    _require(role, {ActorRole.AUTHOR, ActorRole.HOST})

    current_round = int(paper["round"])
    all_reviewer_rows = repository.list_paper_reviewers(paper_id, round_=current_round)
    eligible_reviewer_user_ids = {
        reviewer["user_id"]
        for reviewer in all_reviewer_rows
        if reviewer["status"] != ReviewerStatus.DECLINED.value
    }

    if user_ids:
        target_ids = [uid for uid in user_ids if uid in eligible_reviewer_user_ids]
    else:
        target_ids = list(eligible_reviewer_user_ids)

    if not target_ids:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "No matching reviewers to notify")

    title = paper.get("title") or paper_id
    actor_name = getattr(actor, "display_name", None) or getattr(actor, "email", None) or "An author"
    overleaf_url = paper.get("overleaf_url") or ""
    body_parts = [
        (
            f"{actor_name} asked you to check the Overleaf discussion for '{title}'. "
            f"There may be a new author follow-up or question on your review comments."
        )
    ]
    if overleaf_url:
        body_parts.append(f"Overleaf: {overleaf_url}")
    if message and message.strip():
        body_parts.append(f"Author note:\n{message.strip()}")

    body = "\n\n".join(body_parts)

    notifications.notify_many(
        target_ids,
        type_="author_message",
        subject=f"Please check Overleaf for updates on '{title}'",
        message=body,
        send_mail=True,
        email_message=build_message(
            f"{actor_name} asked you to check the Overleaf discussion for '{title}'.",
            _notification_context(
                paper,
                dashboard_url=reviewer_dashboard_url(),
            ),
            extra_blocks=[
                f"Author note:\n{message.strip()}" if message and message.strip() else "",
            ],
        ),
    )

    activity.log(
        paper_id=paper_id,
        lab_id=paper["lab_id"],
        actor_id=str(actor.id),
        event_type="author.notified_reviewers",
        payload={"target_user_ids": target_ids, "custom_message": bool(message and message.strip())},
    )


def delete_paper(paper_id: str, actor: User) -> None:
    """Host-only hard delete — permanently removes the paper and all history."""
    paper = _load_paper_or_404(paper_id)
    role = _resolve_role(paper, actor)
    _require(role, {ActorRole.HOST})

    title = paper.get("title") or paper_id
    author_ids, reviewer_ids = _paper_notification_recipient_ids(paper_id)

    # Build notification before deleting so meta/lab data is still accessible.
    author_email_msg = build_message(
        f"A paper you authored, '{title}', was permanently deleted from your lab.",
        _notification_context(paper, dashboard_url=papers_dashboard_url()),
        extra_blocks=[
            "This paper and its archived history are no longer available in Team13.",
        ],
    )
    reviewer_email_msg = build_message(
        f"A paper you reviewed, '{title}', was permanently deleted from your lab.",
        _notification_context(paper, dashboard_url=reviewer_dashboard_url()),
        extra_blocks=[
            "This paper and its archived history are no longer available in Team13.",
        ],
    )

    repository.hard_delete_paper(paper_id)

    log.info(
        "paper.delete notifying authors=%d reviewers=%d paper_id=%s title=%r",
        len(author_ids),
        len(reviewer_ids),
        paper_id,
        title,
    )

    subject = f"Paper deleted: {title}"
    in_app_message = f"The host permanently deleted '{title}' from your lab."

    notifications.notify_many(
        author_ids,
        type_="paper_deleted",
        subject=subject,
        message=in_app_message,
        send_mail=True,
        email_message=author_email_msg,
    )
    notifications.notify_many(
        reviewer_ids,
        type_="paper_deleted",
        subject=subject,
        message=in_app_message,
        send_mail=True,
        email_message=reviewer_email_msg,
    )


def archive_paper(paper_id: str, actor: User) -> None:
    """Host-only soft archive — hides the paper but preserves round history."""
    paper = _load_paper_or_404(paper_id)
    role = _resolve_role(paper, actor)
    _require(role, {ActorRole.HOST})

    lab_id = paper["lab_id"]
    title = paper.get("title") or paper_id
    author_ids, reviewer_ids = _paper_notification_recipient_ids(paper_id)

    repository.archive_paper(paper_id, str(actor.id))

    notifications.notify_many(
        author_ids,
        type_="paper_archived",
        subject="A paper has been archived",
        message=f"The host archived '{title}' from your lab.",
        send_mail=True,
        email_message=build_message(
            f"A paper you authored, '{title}', was archived in your lab.",
            _notification_context(
                paper,
                dashboard_url=papers_dashboard_url(),
            ),
            extra_blocks=[
                "This paper has been removed from active workflows, but its history is preserved.",
            ],
        ),
    )
    notifications.notify_many(
        reviewer_ids,
        type_="paper_archived",
        subject="A paper has been archived",
        message=f"The host archived '{title}' from your lab.",
        send_mail=True,
        email_message=build_message(
            f"A paper you reviewed, '{title}', was archived in your lab.",
            _notification_context(
                paper,
                dashboard_url=reviewer_dashboard_url(),
            ),
            extra_blocks=[
                "This paper has been removed from active workflows, but its history is preserved.",
            ],
        ),
    )

    activity.log(
        paper_id=paper_id,
        lab_id=lab_id,
        actor_id=str(actor.id),
        event_type="paper.archived",
        payload={"title": title},
    )


def restart_round(paper_id: str, actor: User) -> PaperOut:
    paper = _load_paper_or_404(paper_id)
    role = _resolve_role(paper, actor)
    _require(role, {ActorRole.HOST, ActorRole.AUTHOR})

    try:
        updated = repository.restart_round(paper_id)
    except ConflictError as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, str(exc))

    activity.log(
        paper_id=paper_id,
        lab_id=paper["lab_id"],
        actor_id=str(actor.id),
        event_type=activity.EVT_PAPER_RESTARTED,
        payload={"new_round": updated["round"]},
    )

    notifications.notify_many(
        list(repository.list_paper_author_ids(paper_id)),
        type_="paper_restarted",
        subject="New review round started",
        message=f"Round {updated['round']} has begun for '{updated.get('title') or paper_id}'.",
        send_mail=False,
    )

    return _build_paper(repository.get_paper(paper_id) or updated)


def list_activity(paper_id: str, actor: User) -> list[ActivityOut]:
    paper = _load_paper_or_404(paper_id)
    _resolve_role(paper, actor)
    rows = repository.list_activity_for_paper(paper_id)
    return [
        ActivityOut(
            id=row["id"],
            paper_id=row["paper_id"],
            lab_id=row["lab_id"],
            actor_id=row.get("actor_id"),
            event_type=row["event_type"],
            payload=row.get("payload") or {},
            created_at=_parse_dt(row["created_at"]),
        )
        for row in rows
    ]


def _date_str(value: Any) -> str:
    dt = _parse_dt(value)
    return dt.date().isoformat() if dt else ""


def get_review_heatmap(lab_id: str, actor: User) -> list[ReviewHeatmapItem]:
    """Daily count of completed reviews in the lab — fuels the
    contribution-style heatmap."""
    _require_lab_member(lab_id, actor)
    rows = repository.list_completed_reviews_for_lab(lab_id)

    by_day: dict[str, int] = {}
    for row in rows:
        day = _date_str(row.get("completed_at"))
        if not day:
            continue
        by_day[day] = by_day.get(day, 0) + 1

    return [
        ReviewHeatmapItem(date=day, count=count)
        for day, count in sorted(by_day.items())
    ]


def _user_brief_from_paper_reviewer(row: dict[str, Any]) -> UserBrief:
    paper_reviewer = row.get("paper_reviewers") or {}
    user_row = paper_reviewer.get("users") or {}
    return _user_brief(user_row | {"id": paper_reviewer.get("user_id") or user_row.get("id")})


def _rating_average(row: dict[str, Any]) -> float:
    scores = [
        row.get("quality_score"),
        row.get("quantity_score"),
        row.get("timeliness_score"),
    ]
    present_scores = [float(score) for score in scores if score is not None]
    if present_scores:
        return sum(present_scores) / len(present_scores)
    legacy_rating = row.get("rating")
    return float(legacy_rating) if legacy_rating is not None else 0.0


def get_reviewer_leaderboard(
    lab_id: str, actor: User
) -> list[ReviewerLeaderboardItem]:
    """Reviewers ranked by average author rating (descending). Tie
    breaker is total ratings, then total completed reviews."""
    _require_lab_member(lab_id, actor)

    rating_rows = repository.list_ratings_for_lab(lab_id)
    completed_rows = repository.list_completed_reviews_for_lab(lab_id)

    # Aggregate ratings per reviewer user
    by_user_rating: dict[str, list[int]] = {}
    user_info: dict[str, dict[str, Any]] = {}
    for row in rating_rows:
        paper_reviewer = row.get("paper_reviewers") or {}
        user_id = paper_reviewer.get("user_id")
        if not user_id:
            continue
        by_user_rating.setdefault(user_id, []).append(int(row.get("rating") or 0))
        users = paper_reviewer.get("users") or {}
        if user_id not in user_info:
            user_info[user_id] = users | {"id": user_id}

    # Count completed reviews per reviewer (also surfaces reviewers with
    # 0 ratings so they still appear in the list).
    completed_counts: dict[str, int] = {}
    for row in completed_rows:
        user_id = row.get("user_id")
        if not user_id:
            continue
        completed_counts[user_id] = completed_counts.get(user_id, 0) + 1
        if user_id not in user_info:
            user_info[user_id] = (row.get("users") or {}) | {"id": user_id}

    items: list[ReviewerLeaderboardItem] = []
    for user_id, info in user_info.items():
        ratings = by_user_rating.get(user_id, [])
        avg = (sum(ratings) / len(ratings)) if ratings else 0.0
        items.append(
            ReviewerLeaderboardItem(
                user=_user_brief(info),
                average_rating=round(avg, 2),
                rating_count=len(ratings),
                completed_review_count=completed_counts.get(user_id, 0),
            )
        )

    items.sort(
        key=lambda i: (
            -i.average_rating,
            -i.rating_count,
            -i.completed_review_count,
            i.user.display_name.lower(),
        )
    )
    return items


def get_reviewer_review_detail(
    lab_id: str, user_id: str, actor: User
) -> ReviewerDetailOut:
    """All ratings for one reviewer in a lab, with rater info and
    comment text."""
    _require_lab_member(lab_id, actor)

    rating_rows = repository.list_ratings_for_lab(lab_id)
    completed_rows = repository.list_completed_reviews_for_lab(lab_id)

    rater_ids: set[str] = set()
    own_ratings: list[dict[str, Any]] = []
    user_info: dict[str, Any] | None = None

    for row in rating_rows:
        paper_reviewer = row.get("paper_reviewers") or {}
        if paper_reviewer.get("user_id") != user_id:
            continue
        own_ratings.append(row)
        if not user_info:
            user_info = (paper_reviewer.get("users") or {}) | {"id": user_id}
        if row.get("rater_id"):
            rater_ids.add(row["rater_id"])

    completed_count = 0
    for row in completed_rows:
        if row.get("user_id") == user_id:
            completed_count += 1
            if not user_info:
                user_info = (row.get("users") or {}) | {"id": user_id}

    if not user_info:
        # Reviewer is not present in this lab's review data
        user_row = repository.get_user(user_id)
        if not user_row:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Reviewer not found")
        user_info = user_row

    raters_lookup: dict[str, dict[str, Any]] = {
        u["id"]: u for u in repository.list_users(rater_ids)
    }

    details: list[ReviewerRatingDetail] = []
    for row in own_ratings:
        rater_id = row.get("rater_id")
        rater_brief: UserBrief | None = None
        if rater_id and rater_id in raters_lookup:
            rater_brief = _user_brief(raters_lookup[rater_id])
        elif rater_id:
            rater_brief = UserBrief(id=rater_id, display_name="Unknown")

        average_score = _rating_average(row)
        fallback_rating = int(row.get("rating") or round(average_score) or 0)
        details.append(
            ReviewerRatingDetail(
                rating_id=row["id"],
                paper_id=row["paper_id"],
                paper_title=row.get("paper_title") or "",
                quality_score=int(row.get("quality_score") or fallback_rating),
                quantity_score=int(row.get("quantity_score") or fallback_rating),
                timeliness_score=int(row.get("timeliness_score") or fallback_rating),
                average_score=round(average_score, 2),
                reason_text=row.get("reason_text"),
                rater=rater_brief,
                round=int(row.get("round") or 0),
                created_at=_parse_dt(row["created_at"]) or datetime.utcnow(),
            )
        )

    details.sort(key=lambda d: d.created_at, reverse=True)

    rating_values = [d.average_score for d in details]
    avg = (sum(rating_values) / len(rating_values)) if rating_values else 0.0

    return ReviewerDetailOut(
        user=_user_brief(user_info),
        average_rating=round(avg, 2),
        rating_count=len(rating_values),
        completed_review_count=completed_count,
        ratings=details,
    )


def get_reviewer_score_timeseries(
    lab_id: str, user_id: str, actor: User
) -> list[ReviewerScoreTimeseriesItem]:
    """Per-day average rating for a reviewer — fuels the activity chart."""
    _require_lab_member(lab_id, actor)

    rating_rows = repository.list_ratings_for_lab(lab_id)
    by_day: dict[str, list[int]] = {}
    for row in rating_rows:
        paper_reviewer = row.get("paper_reviewers") or {}
        if paper_reviewer.get("user_id") != user_id:
            continue
        day = _date_str(row.get("created_at"))
        if not day:
            continue
        by_day.setdefault(day, []).append(int(row.get("rating") or 0))

    out: list[ReviewerScoreTimeseriesItem] = []
    for day in sorted(by_day):
        ratings = by_day[day]
        avg = sum(ratings) / len(ratings)
        out.append(
            ReviewerScoreTimeseriesItem(
                date=day,
                average_rating=round(avg, 2),
                rating_count=len(ratings),
            )
        )
    return out


def list_lab_activity(lab_id: str, actor: User) -> list[ActivityOut]:
    _require_lab_member(lab_id, actor)
    rows = repository.list_activity_for_lab(lab_id)
    return [
        ActivityOut(
            id=row["id"],
            paper_id=row["paper_id"],
            lab_id=row["lab_id"],
            actor_id=row.get("actor_id"),
            event_type=row["event_type"],
            payload=row.get("payload") or {},
            created_at=_parse_dt(row["created_at"]),
        )
        for row in rows
    ]


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _load_paper_or_404(paper_id: str) -> dict[str, Any]:
    paper = repository.get_paper(paper_id)
    if not paper:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Paper not found")
    return paper
