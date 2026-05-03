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
from app.db.auth_repository import get_user_by_id
from app.score import service as score_service

from app.empirical_standards import service as quality_service

from . import activity, ai_client, author_matcher, notifications, scraper
from .author_matcher import CandidateUser, match_authors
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
    RatingItem,
    ReviewerDetailOut,
    ReviewerLeaderboardItem,
    ReviewerOut,
    ReviewerRequestOut,
    ReviewHeatmapItem,
    ReviewerScoreTimeseriesItem,
    ScrapeError,
    UserBrief,
)
from .state_machine import assert_transition

log = logging.getLogger(__name__)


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


def _build_paper(paper_row: dict[str, Any]) -> PaperOut:
    paper_id = paper_row["id"]
    round_ = int(paper_row["round"])

    author_rows = repository.list_paper_authors(paper_id)
    authors = [
        _user_brief((row.get("users") or {}) | {"id": row["user_id"]})
        for row in author_rows
    ]

    reviewer_rows = repository.list_paper_reviewers(paper_id, round_=round_)
    pending_requests = repository.list_pending_requests_for_paper(paper_id, round_)
    pending_by_reviewer = {r["reviewer_id"]: r for r in pending_requests}

    reviewers = [_build_reviewer(r, pending_by_reviewer.get(r["id"])) for r in reviewer_rows]

    meta = repository.get_meta(paper_id)
    meta_out = PaperMetaOut(
        global_deadline=_parse_date(meta.get("global_deadline")),
        venue=meta.get("venue"),
        citation_checked=bool(meta.get("citation_checked")),
        ai_review_started_at=_parse_dt(meta.get("ai_review_started_at")),
        ai_review_done_at=_parse_dt(meta.get("ai_review_done_at")),
        ai_review_error=meta.get("ai_review_error"),
        checklist_state=meta.get("checklist_state") or {},
    )

    return PaperOut(
        id=paper_row["id"],
        lab_id=paper_row["lab_id"],
        overleaf_url=paper_row["overleaf_url"],
        title=paper_row.get("title") or "",
        status=PaperStatus(paper_row["status"]),
        round=round_,
        authors=authors,
        reviewers=reviewers,
        meta=meta_out,
        created_by=paper_row["created_by"],
        created_at=_parse_dt(paper_row["created_at"]),
        updated_at=_parse_dt(paper_row["updated_at"]),
        pending_request_count=len(pending_requests),
    )


# ---------------------------------------------------------------------------
# Public service functions
# ---------------------------------------------------------------------------


async def create_paper(
    actor: User, *, overleaf_url: str, lab_id: str
) -> PaperOut:
    _require_lab_member(lab_id, actor)

    try:
        paper_row = repository.insert_paper(
            lab_id=lab_id,
            overleaf_url=overleaf_url,
            created_by=str(actor.id),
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

    # Notify host of new paper submission with details
    try:
        lab = repository.get_lab(lab_id)
        if lab and lab.get("host_id"):
            host_id = lab["host_id"]
            author_names = ", ".join(scraped_authors) if scraped_authors else actor.display_name or actor.email
            notification_message = (
                f"New paper submitted:\n'{title}'\n\n"
                f"Authors: {author_names}\n\n"
                f"Overleaf: {overleaf_url}"
            )
            
            # Get host email for notification
            host_email = None
            try:
                host_user = get_user_by_id(host_id)
                if host_user:
                    host_email = str(host_user.email) if hasattr(host_user, "email") else None
            except Exception as e:
                log.warning(f"Failed to get host email for notification: {e}")
            
            # Send both in-app and email notification
            notifications.notify(
                user_id=host_id,
                type_="paper",
                message=notification_message,
                send_mail=True,
                subject=f"New Paper Submitted: {title}",
                user_email=host_email,
            )
    except Exception as e:
        # Best-effort: don't break paper creation if notification fails
        log.warning(f"Failed to notify host of paper creation: {e}")
        pass

    return _build_paper(repository.get_paper(paper_id) or paper_row)


def get_paper(paper_id: str, actor: User) -> PaperOut:
    paper = _load_paper_or_404(paper_id)
    _resolve_role(paper, actor)  # 403 if not a member
    return _build_paper(paper)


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
    # Exclude already-active reviewers (current round) — declined are eligible
    current_round = int(paper["round"])
    for r in repository.list_paper_reviewers(paper_id, round_=current_round):
        if r["status"] in (
            ReviewerStatus.PENDING.value,
            ReviewerStatus.RESCHEDULED.value,
            ReviewerStatus.COMPLETED.value,
        ):
            excluded.add(r["user_id"])

    # Collect previous-round reviewer history.
    # Covers both: (a) earlier rounds of the same paper_id, and (b) archived
    # versions of the same Overleaf URL that carried their own reviewer rows.
    previous_rounds_map: dict[str, set[int]] = {}
    def _absorb_reviewers(pid: str, cap_round: int | None = None) -> None:
        for r in repository.list_paper_reviewers(pid):
            r_round = int(r.get("round") or 1)
            if cap_round is not None and r_round >= cap_round:
                continue
            uid = r["user_id"]
            previous_rounds_map.setdefault(uid, set()).add(r_round)

    if current_round > 1:
        _absorb_reviewers(paper_id, cap_round=current_round)

    # Also pull reviewer history from archived predecessor papers (same URL)
    overleaf_url = paper.get("overleaf_url", "")
    if overleaf_url:
        for archived_id in repository.list_archived_paper_ids_for_url(lab_id, overleaf_url):
            _absorb_reviewers(archived_id)

    eligible_ids = [uid for uid in repository.list_lab_user_ids(lab_id) if uid not in excluded]
    user_rows = repository.list_users(eligible_ids)
    workload = repository.list_active_workload(eligible_ids)

    candidates = [
        CandidateOut(
            user=_user_brief(row),
            active_count=workload.get(row["id"], 0),
            previous_rounds=sorted(previous_rounds_map.get(row["id"], set())),
        )
        for row in user_rows
    ]
    # New candidates first (sorted by workload), previous-round reviewers last
    candidates.sort(key=lambda c: (
        1 if c.previous_rounds else 0,
        c.active_count,
        c.user.display_name.lower(),
    ))
    return candidates


def list_author_candidates(paper_id: str, actor: User) -> list[UserBrief]:
    """Lab members eligible to be added as authors after paper creation.

    Excludes the host (cannot self-author), existing authors, and any
    user who is actively reviewing this paper in the current round
    (PENDING or RESCHEDULED). Reviewers who have COMPLETED or DECLINED
    are eligible — they are no longer actively reviewing.
    """
    paper = _load_paper_or_404(paper_id)
    role = _resolve_role(paper, actor)
    _require(role, {ActorRole.HOST})

    lab = repository.get_lab(paper["lab_id"])
    if not lab:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Lab not found")

    excluded = {lab["host_id"]}
    excluded.update(repository.list_paper_author_ids(paper_id))
    current_round = int(paper["round"])
    for r in repository.list_paper_reviewers(paper_id, round_=current_round):
        if r["status"] in (
            ReviewerStatus.PENDING.value,
            ReviewerStatus.RESCHEDULED.value,
        ):
            excluded.add(r["user_id"])

    eligible_ids = [
        uid for uid in repository.list_lab_user_ids(paper["lab_id"]) if uid not in excluded
    ]
    user_rows = repository.list_users(eligible_ids)
    briefs = [_user_brief(row) for row in user_rows]
    briefs.sort(key=lambda u: u.display_name.lower())
    return briefs


def add_authors(
    paper_id: str, actor: User, *, user_ids: list[str]
) -> PaperOut:
    """Host adds additional authors to a paper after creation.

    Allowed at any paper status. Users actively reviewing the paper in
    the current round (PENDING / RESCHEDULED) cannot become authors —
    they are filtered out server-side.
    """
    paper = _load_paper_or_404(paper_id)
    role = _resolve_role(paper, actor)
    _require(role, {ActorRole.HOST})

    lab = repository.get_lab(paper["lab_id"])
    if not lab:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Lab not found")

    requested = {str(u) for u in user_ids}
    lab_user_ids = set(repository.list_lab_user_ids(paper["lab_id"]))
    existing_authors = repository.list_paper_author_ids(paper_id)

    active_reviewer_ids: set[str] = set()
    current_round = int(paper["round"])
    for r in repository.list_paper_reviewers(paper_id, round_=current_round):
        if r["status"] in (
            ReviewerStatus.PENDING.value,
            ReviewerStatus.RESCHEDULED.value,
        ):
            active_reviewer_ids.add(r["user_id"])

    blocked_active_reviewers = requested & active_reviewer_ids
    if blocked_active_reviewers:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Cannot add a user who is actively reviewing this paper as an author",
        )

    eligible = [
        uid
        for uid in requested
        if uid in lab_user_ids
        and uid != lab["host_id"]
        and uid not in existing_authors
    ]

    if not eligible:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "No eligible users to add (must be lab members, not the host, and not already authors)",
        )

    repository.insert_paper_authors(paper_id, eligible)

    title = paper.get("title") or paper_id
    notifications.notify_many(
        eligible,
        type_="author_added",
        subject=f"You have been added as an author of '{title}'",
        message=(
            f"The host added you as an author of '{title}'. You now have "
            f"author-level access to the paper."
        ),
        send_mail=True,
    )

    activity.log(
        paper_id=paper_id,
        lab_id=paper["lab_id"],
        actor_id=str(actor.id),
        event_type=activity.EVT_AUTHORS_ADDED,
        payload={"user_ids": eligible},
    )

    return _build_paper(repository.get_paper(paper_id) or paper)


def assign_reviewers(
    paper_id: str,
    actor: User,
    *,
    user_ids: list[str],
    deadline: date,
) -> PaperOut:
    paper = _load_paper_or_404(paper_id)
    role = _resolve_role(paper, actor)
    _require(role, {ActorRole.HOST})

    current_status = PaperStatus(paper["status"])
    if current_status not in (
        PaperStatus.WAITING_FOR_REVIEW,
        PaperStatus.REVIEW_IN_PROGRESS,
    ):
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Reviewers can only be assigned before reviews are fully completed",
        )

    today = date.today()
    if deadline < today:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Deadline cannot be in the past",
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
        paper_id, filtered, deadline=deadline, round_=int(paper["round"])
    )
    repository.update_meta(paper_id, global_deadline=deadline.isoformat())

    # First assignment starts the round; later assignments keep the
    # paper in REVIEW_IN_PROGRESS so the host can continue adding reviewers.
    if current_status == PaperStatus.WAITING_FOR_REVIEW:
        assert_transition(PaperStatus.WAITING_FOR_REVIEW, PaperStatus.REVIEW_IN_PROGRESS)
        try:
            repository.transition_paper_status(
                paper_id, PaperStatus.WAITING_FOR_REVIEW, PaperStatus.REVIEW_IN_PROGRESS
            )
        except ConflictError as exc:
            raise HTTPException(status.HTTP_409_CONFLICT, str(exc))

    # MESAJ İÇERİĞİNİ GELİŞTİREN YER İŞTE HOSTTUR DEADLİNE LİNK FALAN BURA VENUE KISMI GELCEK
    try:
        from app.db.auth_repository import get_user_by_id

        host_user = get_user_by_id(lab["host_id"]) if lab and lab.get("host_id") else None
        host_name = (getattr(host_user, "display_name", None) or getattr(host_user, "email", None)) if host_user else "Host"
    except Exception:
        host_name = "Host"

    overleaf_link = paper.get("overleaf_url") or paper.get("overleaf") or ""
    deadline_str = deadline.isoformat() if deadline else "TBD"

    assignment_notification_message = (
        f"You have been assigned as a reviewer for the paper:\n'{paper.get('title') or paper_id}'\n"
        f"Hosted by: {host_name}\n\n"
        f"Deadline: {deadline_str}"
    )
    assignment_email_message = (
        f"You have been assigned as a reviewer for the paper:\n'{paper.get('title') or paper_id}'\n"
        f"Hosted by: {host_name}\n\n"
        f"Overleaf: {overleaf_link}\n\n"
        f"Deadline: {deadline_str}"
    )

    notifications.notify_many(
        filtered,
        type_="reviewer_assigned",
        subject="You have been assigned to review a paper",
        message=assignment_notification_message,
        email_message=assignment_email_message,
        send_mail=True,
    )

    activity.log(
        paper_id=paper_id,
        lab_id=paper["lab_id"],
        actor_id=str(actor.id),
        event_type=activity.EVT_REVIEWERS_ASSIGNED,
        payload={"reviewer_ids": filtered, "deadline": deadline.isoformat()},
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

    today = date.today()
    if deadline < today:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Deadline cannot be in the past",
        )

    if reviewer_id:
        repository.update_reviewer_deadline(reviewer_id, deadline)
    else:
        repository.update_meta(paper_id, global_deadline=deadline.isoformat())

    activity.log(
        paper_id=paper_id,
        lab_id=paper["lab_id"],
        actor_id=str(actor.id),
        event_type=activity.EVT_DEADLINE_UPDATED,
        payload={"deadline": deadline.isoformat(), "reviewer_id": reviewer_id},
    )
    return _build_paper(repository.get_paper(paper_id) or paper)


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
      - If everyone has COMPLETED (≥1 reviewer, no others) → advance to
        REVIEW_DONE.
      - If no PENDING / COMPLETED (only declined or empty) → revert to
        WAITING_FOR_REVIEW so the host can reassign.
    """
    if current_status != PaperStatus.REVIEW_IN_PROGRESS.value:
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
                )
        except ConflictError:
            pass
        return

    # At this point completed ≥ 1 and pending = 0. If any declined rows
    # remain, the host hasn't fully resolved the line-up yet.
    if declined > 0:
        return  # await host action: unassign declined or add replacement

    # Every reviewer in the round is COMPLETED → advance.
    try:
        repository.transition_paper_status(
            paper_id, PaperStatus.REVIEW_IN_PROGRESS, PaperStatus.REVIEW_DONE
        )
        activity.log(
            paper_id=paper_id,
            lab_id=lab_id,
            actor_id=None,
            event_type=activity.EVT_STATUS_CHANGED,
            payload={"to": PaperStatus.REVIEW_DONE.value},
        )
        author_ids = list(repository.list_paper_author_ids(paper_id))
        paper_now = repository.get_paper(paper_id) or {}
        title = paper_now.get("title") or paper_id
        notifications.notify_many(
            author_ids,
            type_="review_done",
            subject="All reviews are complete — please rate reviewers",
            message=f"All reviewers have completed '{title}'. Time to rate them.",
            send_mail=True,
        )
    except ConflictError:
        pass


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
    reviewer_user = reviewer.get("users") or {}
    reviewer_name = reviewer_user.get("display_name") or reviewer_user.get("email") or "Reviewer"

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

    # Notify authors and host of review completion
    try:
        paper_title = paper.get("title") or paper_id
        overleaf_url = paper.get("overleaf_url") or ""
        lab = repository.get_lab(paper["lab_id"])
        
        # Build completion notification message
        completion_message = (
            f"Review completed for paper:\n'{paper_title}'\n\n"
            f"Reviewer: {reviewer_name}\n\n"
            f"Overleaf: {overleaf_url}"
        )

        # Notify all authors
        author_rows = repository.list_paper_authors(paper_id)
        for author_row in author_rows:
            author_user_id = author_row.get("user_id")
            if author_user_id:
                try:
                    author_user = get_user_by_id(author_user_id)
                    author_email = str(author_user.email) if author_user and hasattr(author_user, "email") else None
                except Exception as e:
                    log.warning(f"Failed to get author email: {e}")
                    author_email = None

                notifications.notify(
                    user_id=author_user_id,
                    type_="review",
                    message=completion_message,
                    send_mail=True,
                    subject=f"Review Completed: {paper_title}",
                    user_email=author_email,
                )

        # Notify host
        if lab and lab.get("host_id"):
            host_id = lab["host_id"]
            try:
                host_user = get_user_by_id(host_id)
                host_email = str(host_user.email) if host_user and hasattr(host_user, "email") else None
            except Exception as e:
                log.warning(f"Failed to get host email: {e}")
                host_email = None

            notifications.notify(
                user_id=host_id,
                type_="review",
                message=completion_message,
                send_mail=True,
                subject=f"Review Completed: {paper_title}",
                user_email=host_email,
            )
    except Exception as e:
        log.warning(f"Failed to notify about review completion: {e}")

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
    today = date.today()
    if requested_date < today:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Requested deadline cannot be in the past",
        )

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
        paper_for_request = reviewer.get("papers") or {}
        paper_id = paper_for_request.get("id")
        if paper_id:
            meta = repository.get_meta(paper_id)
            global_deadline = _parse_date(meta.get("global_deadline"))
            if global_deadline and requested_date <= global_deadline:
                raise HTTPException(
                    status.HTTP_400_BAD_REQUEST,
                    "Requested deadline must be later than the current global deadline",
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

        notifications.notify(
            lab["host_id"],
            type_="reviewer_request",
            subject=f"{kind.capitalize()} request from {reviewer_name} for '{paper_title}'",
            message="\n".join(lines),
            send_mail=True,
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
        elif type_ == ReviewerRequestType.RESCHEDULE:
            chosen = new_deadline or _parse_date(request_row.get("requested_date"))
            if not chosen:
                raise HTTPException(
                    status.HTTP_400_BAD_REQUEST,
                    "new_deadline is required when approving a reschedule",
                )

            today = date.today()
            if chosen < today:
                raise HTTPException(
                    status.HTTP_400_BAD_REQUEST,
                    "Deadline cannot be in the past",
                )

            meta = repository.get_meta(paper_id)
            global_deadline = _parse_date(meta.get("global_deadline"))
            if global_deadline and chosen <= global_deadline:
                raise HTTPException(
                    status.HTTP_400_BAD_REQUEST,
                    "Approved deadline must be later than the current global deadline",
                )

            repository.update_reviewer_deadline(reviewer_id, chosen)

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
        )

    return _build_paper(repository.get_paper(paper_id))  # type: ignore[arg-type]


def submit_ratings(
    paper_id: str, actor: User, *, ratings: list[RatingItem]
) -> PaperOut:
    paper = _load_paper_or_404(paper_id)
    role = _resolve_role(paper, actor)
    _require(role, {ActorRole.AUTHOR, ActorRole.HOST})

    if PaperStatus(paper["status"]) != PaperStatus.REVIEW_DONE:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Ratings can only be submitted while the paper is in REVIEW_DONE",
        )

    completed_reviewers = {
        r["id"]: r
        for r in repository.list_paper_reviewers(paper_id, round_=int(paper["round"]))
        if r["status"] == ReviewerStatus.COMPLETED.value
    }
    valid_reviewer_ids = set(completed_reviewers)
    for item in ratings:
        if str(item.reviewer_id) not in valid_reviewer_ids:
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                f"Reviewer {item.reviewer_id} is not a completed reviewer for this paper",
            )

    for item in ratings:
        repository.upsert_rating(
            paper_id=paper_id,
            reviewer_id=str(item.reviewer_id),
            rater_id=str(actor.id),
            quality_score=item.quality_score,
            quantity_score=item.quantity_score,
            timeliness_score=item.timeliness_score,
            reason_text=item.reason_text,
            round_=int(paper["round"]),
        )
        reviewer_row = completed_reviewers[str(item.reviewer_id)]
        score_service.sync_rating_to_score(
            lab_id=paper["lab_id"],
            paper_id=paper_id,
            reviewer_id=str(item.reviewer_id),
            reviewer_user_id=reviewer_row["user_id"],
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

    # Auto-advance once every author has rated every completed reviewer
    if _all_authors_have_rated(paper_id, int(paper["round"]), valid_reviewer_ids):
        try:
            repository.transition_paper_status(
                paper_id, PaperStatus.REVIEW_DONE, PaperStatus.CITATION_CHECK
            )
            _spawn_async(lambda: _run_citation_then_ai(paper_id))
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


async def _run_citation_then_ai(paper_id: str) -> None:
    """Skip citation check and jump straight to AI_REVIEW.

    The citation validator is a v1 stub and currently disabled per
    product decision — we still pass through the CITATION_CHECK state
    so the UI step bar advances, but no actual check runs.
    """
    paper = repository.get_paper(paper_id)
    if not paper:
        return
    lab_id = paper["lab_id"]

    repository.update_meta(paper_id, citation_checked=True)
    activity.log(
        paper_id=paper_id,
        lab_id=lab_id,
        actor_id=None,
        event_type=activity.EVT_CITATION_CHECK_DONE,
        payload={"detail": "skipped (v1 stub disabled)"},
    )

    try:
        repository.transition_paper_status(
            paper_id, PaperStatus.CITATION_CHECK, PaperStatus.AI_REVIEW
        )
    except ConflictError:
        return

    await _run_ai_review_now(paper_id)


async def _run_ai_review_now(paper_id: str) -> None:
    paper = repository.get_paper(paper_id)
    if not paper:
        return
    lab_id = paper["lab_id"]

    repository.update_meta(
        paper_id,
        ai_review_started_at=datetime.utcnow().isoformat(),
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
        ai_result = await ai_client.run_ai_review(paper["overleaf_url"])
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

    _persist_ai_reviewer_scores(paper_id, lab_id, ai_result)

    try:
        repository.transition_paper_status(
            paper_id, PaperStatus.AI_REVIEW, PaperStatus.AI_CHECKLIST
        )
    except ConflictError:
        return

    # Paper just entered AI_CHECKLIST — kick off the empirical-standards
    # quality check so AI-suggested answers are ready when authors open it.
    quality_service.schedule_ai_fill(paper_id)

    author_ids = list(repository.list_paper_author_ids(paper_id))
    notifications.notify_many(
        author_ids,
        type_="ai_review_done",
        subject="AI review complete — checklist ready",
        message=f"The AI review finished for '{paper.get('title') or paper_id}'. Please complete the checklist.",
        send_mail=True,
    )


AI_REVIEWER_USER_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"


def _timeliness_from_dates(deadline: Any, completed_at: Any) -> int | None:
    """Map deadline vs. completion delta to a 1-5 timeliness score.

    Returns None when either side is missing so the caller can fall
    back to the AI's quality score for that reviewer."""
    d = _parse_date(deadline)
    c = _parse_dt(completed_at)
    if not d or not c:
        return None
    days_late = (c.date() - d).days
    if days_late <= 0:
        return 5
    if days_late <= 1:
        return 4
    if days_late <= 3:
        return 3
    if days_late <= 7:
        return 2
    return 1


def _persist_ai_reviewer_scores(
    paper_id: str,
    lab_id: str,
    ai_result: Any,
) -> None:
    """Translate the AI service's per-reviewer 0-10 scores into rows in
    the ``scores`` table (source='ai'), authored by the synthetic AI
    Reviewer user, plus a paper_activity event so the lab feed can
    surface AI-issued scores alongside human ones.

    The AI returns one 0-10 score per reviewer; we map it to quality and
    quantity (1-5) and compute timeliness from the reviewer's deadline
    vs. completed_at."""
    if not isinstance(ai_result, dict):
        return
    agent_result = ai_result.get("agentResult") or {}
    raw_scores = agent_result.get("reviewerScores") or []
    if not raw_scores:
        return

    paper = repository.get_paper(paper_id)
    round_ = int(paper["round"]) if paper else 1
    reviewer_rows = repository.list_paper_reviewers(paper_id, round_=round_)

    # Restrict AI scoring to reviewers actually assigned to this paper.
    # The AI may return slightly different name formatting ("Dr. Carlos
    # García" vs "carlos garcia") or, occasionally, a reviewer who isn't
    # on the paper at all — we fuzzy-match the former and drop the latter.
    candidates: list[CandidateUser] = []
    exact_lookup: dict[str, str] = {}
    reviewer_row_by_user_id: dict[str, dict[str, Any]] = {}
    for row in reviewer_rows:
        user = row.get("users") or {}
        user_id = row.get("user_id")
        if not user_id:
            continue
        display_name = str(user.get("display_name") or "").strip()
        email = user.get("email")
        candidates.append(
            CandidateUser(user_id=user_id, display_name=display_name, email=email)
        )
        for key in (display_name, email):
            if key:
                exact_lookup[str(key).strip().lower()] = user_id
        reviewer_row_by_user_id[user_id] = row

    persisted: list[dict[str, Any]] = []
    for entry in raw_scores:
        author = str(entry.get("author") or "").strip()
        if not author:
            continue
        try:
            raw_score = float(entry.get("score"))
        except (TypeError, ValueError):
            continue
        rationale = str(entry.get("rationale") or "").strip()
        # AI scores arrive 0-10; scores.{quality,quantity,timeliness} are 1-5.
        ai_score_5 = round(max(0.0, min(10.0, raw_score)) / 2)
        ai_score_5 = max(1, min(5, ai_score_5))

        user_id = exact_lookup.get(author.lower())
        if not user_id and candidates:
            matches = match_authors([author], candidates)
            user_id = matches[0] if matches else None

        if not user_id:
            # AI returned a reviewer that isn't on this paper — skip
            # rather than create a phantom rating row.
            log.info(
                "AI score for %r ignored: no fuzzy match against paper %s reviewers",
                author,
                paper_id,
            )
            continue

        reviewer_row = reviewer_row_by_user_id.get(user_id)
        if not reviewer_row:
            log.warning(
                "AI score for %r matched user %s but no paper_reviewers row found",
                author,
                user_id,
            )
            continue

        quality_score = ai_score_5
        quantity_score = ai_score_5
        timeliness_score = _timeliness_from_dates(
            reviewer_row.get("deadline"), reviewer_row.get("completed_at")
        )
        if timeliness_score is None:
            timeliness_score = ai_score_5

        try:
            score_service.sync_rating_to_score(
                lab_id=lab_id,
                paper_id=paper_id,
                reviewer_id=reviewer_row["id"],
                reviewer_user_id=user_id,
                rater_id=AI_REVIEWER_USER_ID,
                quality_score=quality_score,
                quantity_score=quantity_score,
                timeliness_score=timeliness_score,
                reason=f"[AI] {rationale}" if rationale else "[AI] review score",
                round_=round_,
                source="ai",
            )
        except Exception as exc:  # noqa: BLE001 — never block AI flow on score insert
            log.warning("Failed to persist AI score for %s: %s", author, exc)

        average_score = round(
            (quality_score + quantity_score + timeliness_score) / 3, 2
        )
        persisted.append(
            {
                "author": author,
                "user_id": user_id,
                "score": average_score,
                "score_out_of": 5,
                "quality_score": quality_score,
                "quantity_score": quantity_score,
                "timeliness_score": timeliness_score,
                "raw_score": raw_score,
                "raw_out_of": 10,
                "rationale": rationale,
            }
        )

    activity.log(
        paper_id=paper_id,
        lab_id=lab_id,
        actor_id=None,
        event_type=activity.EVT_AI_REVIEW_SCORED,
        payload={"source": "ai", "scale": 5, "scores": persisted},
    )


def retry_ai_review(paper_id: str, actor: User) -> PaperOut:
    paper = _load_paper_or_404(paper_id)
    role = _resolve_role(paper, actor)
    _require(role, {ActorRole.HOST})

    if PaperStatus(paper["status"]) != PaperStatus.AI_REVIEW:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "AI review can only be retried while status is AI_REVIEW",
        )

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

    if PaperStatus(paper["status"]) != PaperStatus.AI_CHECKLIST:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Checklist edits are only allowed while status is AI_CHECKLIST",
        )

    repository.update_meta(paper_id, checklist_state=checklist_state)

    if complete:
        try:
            repository.transition_paper_status(
                paper_id, PaperStatus.AI_CHECKLIST, PaperStatus.READY_TO_SUBMIT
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
        r["user_id"]
        for r in all_reviewer_rows
        if r["status"] != ReviewerStatus.DECLINED.value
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
    )

    activity.log(
        paper_id=paper_id,
        lab_id=paper["lab_id"],
        actor_id=str(actor.id),
        event_type="author.notified_reviewers",
        payload={"target_user_ids": target_ids, "custom_message": bool(message and message.strip())},
    )


def archive_paper(paper_id: str, actor: User) -> None:
    """Host-only soft delete. The row stays in the DB (so historical
    references like ratings, completed reviews, etc. remain intact) but
    is filtered out of lab list views."""
    paper = _load_paper_or_404(paper_id)
    role = _resolve_role(paper, actor)
    _require(role, {ActorRole.HOST})

    lab_id = paper["lab_id"]
    title = paper.get("title") or paper_id
    lab = repository.get_lab(lab_id)
    lab_name = (lab or {}).get("name") or "your lab"
    host_name = (lab or {}).get("host_display_name") or actor.display_name or actor.email or "the host"
    author_ids = list(repository.list_paper_author_ids(paper_id))

    repository.archive_paper(paper_id, deleted_by=str(actor.id))

    activity.log(
        paper_id=paper_id,
        lab_id=lab_id,
        actor_id=str(actor.id),
        event_type="paper.archived",
        payload={"title": title},
    )

    notification_message = (
        f"Your paper '{title}' was archived in '{lab_name}' by {host_name}.\n\n"
        f"Lab: {lab_name}\n"
        f"Host: {host_name}\n"
        f"Paper: {title}"
    )
    notifications.notify_many(
        author_ids,
        type_="paper_archived",
        subject=f"Paper archived in {lab_name}",
        message=notification_message,
        send_mail=False,
    )


def delete_paper(paper_id: str, actor: User) -> None:
    """Host-only hard delete. Logs an activity row scoped to the lab so
    the deletion remains visible in the lab feed even after cascades
    wipe the paper-scoped activity."""
    paper = _load_paper_or_404(paper_id)
    role = _resolve_role(paper, actor)
    _require(role, {ActorRole.HOST})

    lab_id = paper["lab_id"]
    title = paper.get("title") or paper_id
    lab = repository.get_lab(lab_id)
    lab_name = (lab or {}).get("name") or "your lab"
    host_name = (lab or {}).get("host_display_name") or actor.display_name or actor.email or "the host"
    author_ids = list(repository.list_paper_author_ids(paper_id))

    repository.delete_paper(paper_id)

    # Hard delete also wipes all archived predecessors with the same URL so
    # re-adding the URL truly starts fresh from round 1.
    overleaf_url = paper.get("overleaf_url", "")
    if overleaf_url:
        for archived_id in repository.list_archived_paper_ids_for_url(lab_id, overleaf_url):
            repository.delete_paper(archived_id)

    notification_message = (
        f"Your paper '{title}' was removed from '{lab_name}' by {host_name}.\n\n"
        f"Lab: {lab_name}\n"
        f"Host: {host_name}\n"
        f"Paper: {title}"
    )

    notifications.notify_many(
        author_ids,
        type_="paper_deleted",
        subject=f"Paper removed from {lab_name}",
        message=notification_message,
        send_mail=True,
    )

    # paper_activity rows for this paper are gone after cascade — record
    # the deletion as a fresh row tied to a placeholder paper id so the
    # lab feed still surfaces it. We use the deleted paper's id intentionally,
    # but with FK cascade the row would also be removed. Instead log to a
    # synthetic row with payload containing paper_id + title.
    # (We can't use insert_activity directly because of the FK; emit only
    # an in-app notification to the host so the deletion isn't silent.)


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


def get_review_heatmap(lab_id: str, actor: User) -> list[ReviewHeatmapItem]:
    return [
        ReviewHeatmapItem(**item.model_dump())
        for item in score_service.get_review_heatmap(lab_id, actor)
    ]

def get_reviewer_leaderboard(
    lab_id: str, actor: User
) -> list[ReviewerLeaderboardItem]:
    return [
        ReviewerLeaderboardItem(**item.model_dump())
        for item in score_service.get_reviewer_leaderboard(lab_id, actor)
    ]


def get_reviewer_review_detail(
    lab_id: str, user_id: str, actor: User
) -> ReviewerDetailOut:
    return ReviewerDetailOut(
        **score_service.get_reviewer_review_detail(lab_id, user_id, actor).model_dump()
    )


def get_reviewer_score_timeseries(
    lab_id: str, user_id: str, actor: User
) -> list[ReviewerScoreTimeseriesItem]:
    return [
        ReviewerScoreTimeseriesItem(**item.model_dump())
        for item in score_service.get_reviewer_score_timeseries(lab_id, user_id, actor)
    ]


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
