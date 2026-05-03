from __future__ import annotations

from datetime import date, datetime, timezone
from typing import Any

from fastapi import HTTPException, status

from app.auth.auth_model import User
from app.db import score_repository as repository

from .model import Score
from .schema import (
    ReviewHeatmapItem,
    ReviewerDetailOut,
    ReviewerLeaderboardItem,
    ReviewerPerformancePeriodStats,
    ReviewerPerformanceStats,
    ReviewerRatingDetail,
    ReviewerScoreTimeseriesItem,
    ReviewerStats,
    UserBrief,
)


def _user_brief(row: dict[str, Any]) -> UserBrief:
    return UserBrief(
        id=row["id"],
        display_name=row.get("display_name") or row.get("email") or "Unknown",
        email=row.get("email"),
        photo_url=row.get("photo_url"),
    )


def _user_brief_from_paper_reviewer(row: dict[str, Any]) -> UserBrief:
    paper_reviewer = row.get("paper_reviewers") or {}
    user_row = paper_reviewer.get("users") or {}
    return _user_brief(
        user_row | {"id": paper_reviewer.get("user_id") or user_row.get("id")}
    )


def _require_lab_member(lab_id: str, actor: User) -> None:
    lab = repository.get_lab(lab_id)
    if not lab:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Lab not found")
    if str(actor.id) not in repository.list_lab_user_ids(lab_id):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Not a member of this lab")


def _parse_dt(value: Any) -> datetime | None:
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    if isinstance(value, date):
        return datetime(value.year, value.month, value.day, tzinfo=timezone.utc)
    if isinstance(value, str) and value:
        try:
            parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
            return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)
        except ValueError:
            try:
                parsed = datetime.fromisoformat(value[:19])
                return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)
            except ValueError:
                return None
    return None


def _date_str(value: Any) -> str:
    dt = _parse_dt(value)
    return dt.date().isoformat() if dt else ""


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


def _period_start(period: str) -> datetime | None:
    now = datetime.now(timezone.utc)
    if period == "monthly":
        return datetime(now.year, now.month, 1, tzinfo=timezone.utc)
    if period == "yearly":
        return datetime(now.year, 1, 1, tzinfo=timezone.utc)
    return None


def _in_period(value: Any, period: str) -> bool:
    start = _period_start(period)
    if start is None:
        return True
    dt = _parse_dt(value)
    return bool(dt and dt >= start)


def _assignment_period_summary(
    assignments: list[dict[str, Any]],
    ratings: list[dict[str, Any]],
    user_id: str,
    period: str,
) -> ReviewerPerformancePeriodStats:
    scoped_assignments = [
        assignment
        for assignment in assignments
        if _in_period(assignment.get("assigned_at"), period)
    ]
    scoped_completed = [
        assignment for assignment in scoped_assignments if assignment.get("status") == "COMPLETED"
    ]
    scoped_declined = [
        assignment for assignment in scoped_assignments if assignment.get("status") == "DECLINED"
    ]
    scoped_pending = [
        assignment
        for assignment in scoped_assignments
        if assignment.get("status") in {"PENDING", "RESCHEDULED"}
    ]

    on_time = 0
    delayed = 0
    for assignment in scoped_completed:
        completed_at = _parse_dt(assignment.get("completed_at"))
        deadline = _parse_dt(assignment.get("deadline"))
        if not completed_at or not deadline:
            continue
        if completed_at.date() <= deadline.date():
            on_time += 1
        else:
            delayed += 1

    scoped_ratings: list[dict[str, Any]] = []
    for row in ratings:
        paper_reviewer = row.get("paper_reviewers") or {}
        if paper_reviewer.get("user_id") != user_id:
            continue
        if _in_period(row.get("created_at"), period):
            scoped_ratings.append(row)

    rating_values = [_rating_average(row) for row in scoped_ratings]
    average_score = (sum(rating_values) / len(rating_values)) if rating_values else 0.0
    quality_values = [
        float(row["quality_score"])
        for row in scoped_ratings
        if row.get("quality_score") is not None
    ]
    quantity_values = [
        float(row["quantity_score"])
        for row in scoped_ratings
        if row.get("quantity_score") is not None
    ]
    timeliness_values = [
        float(row["timeliness_score"])
        for row in scoped_ratings
        if row.get("timeliness_score") is not None
    ]
    average_quality_score = (
        sum(quality_values) / len(quality_values) if quality_values else average_score
    )
    average_quantity_score = (
        sum(quantity_values) / len(quantity_values) if quantity_values else average_score
    )
    average_timeliness_score = (
        sum(timeliness_values) / len(timeliness_values)
        if timeliness_values
        else average_score
    )

    total_review_decisions = len(scoped_completed) + len(scoped_declined)
    acceptance_rate = (
        round((len(scoped_completed) / total_review_decisions) * 100, 2)
        if total_review_decisions
        else 0.0
    )
    rejection_rate = (
        round((len(scoped_declined) / total_review_decisions) * 100, 2)
        if total_review_decisions
        else 0.0
    )
    on_time_rate = (
        round((on_time / len(scoped_completed)) * 100, 2) if scoped_completed else 0.0
    )
    delayed_rate = (
        round((delayed / len(scoped_completed)) * 100, 2) if scoped_completed else 0.0
    )

    return ReviewerPerformancePeriodStats(
        assigned_count=len(scoped_assignments),
        completed_count=len(scoped_completed),
        accepted_count=len(scoped_completed),
        rejected_count=len(scoped_declined),
        pending_count=len(scoped_pending),
        acceptance_rate=acceptance_rate,
        rejection_rate=rejection_rate,
        on_time_count=on_time,
        delayed_count=delayed,
        on_time_rate=on_time_rate,
        delayed_rate=delayed_rate,
        average_score=round(average_score, 2),
        average_quality_score=round(average_quality_score, 2),
        average_quantity_score=round(average_quantity_score, 2),
        average_timeliness_score=round(average_timeliness_score, 2),
    )


# ---------------------------------------------------------------------------
# Legacy score-table service
# ---------------------------------------------------------------------------


def seed_mock_data():
    return

def add_score(
    lab_id: str,
    user_id: str,
    points: int,
    reason: str,
    source: str = "human",
):
    result = repository.insert_score(
        lab_id=lab_id,
        user_id=user_id,
        role="reviewer",
        points=points,
        reason=reason,
        source=source,
    )
    if result.data:
        return result.data[0]
    return Score.create(
        lab_id, user_id, "reviewer", points, reason, source=source
    ).model_dump()


def sync_rating_to_score(
    *,
    lab_id: str,
    paper_id: str,
    reviewer_id: str,
    reviewer_user_id: str,
    rater_id: str,
    quality_score: int,
    quantity_score: int,
    timeliness_score: int,
    reason: str | None,
    round_: int,
    source: str = "human",
) -> None:
    rating = int(round((quality_score + quantity_score + timeliness_score) / 3))
    repository.upsert_rating_score(
        lab_id=lab_id,
        paper_id=paper_id,
        reviewer_id=reviewer_id,
        reviewer_user_id=reviewer_user_id,
        rater_id=rater_id,
        rating=rating,
        quality_score=quality_score,
        quantity_score=quantity_score,
        timeliness_score=timeliness_score,
        reason=reason,
        round_=round_,
        source=source,
    )


def get_user_score(user_id: str):
    result = repository.list_scores_by_user(user_id)
    rows = result.data or []
    return sum((row.get("points") or 0) for row in rows)


def get_lab_leaderboard(lab_id: str):
    result = repository.list_scores_by_lab(lab_id)
    rows = result.data or []

    reviewer_scores: dict[str, int] = {}
    for row in rows:
        if row.get("role") != "reviewer":
            continue
        reviewer_scores[row["user_id"]] = reviewer_scores.get(row["user_id"], 0) + (
            row.get("points") or 0
        )

    return {
        "reviewers": sorted(
            [{"user_id": user_id, "score": score} for user_id, score in reviewer_scores.items()],
            key=lambda item: item["score"],
            reverse=True,
        )
    }


def get_lab_heatmap(lab_id: str):
    result = repository.list_scores_by_lab(lab_id)
    rows = result.data or []

    daily_points: dict[str, int] = {}
    for row in rows:
        day = _date_str(row.get("created_at"))
        daily_points[day] = daily_points.get(day, 0) + (row.get("points") or 0)

    return [{"date": day, "count": points} for day, points in sorted(daily_points.items())]


def get_user_role_timeseries(lab_id: str, user_id: str):
    result = repository.list_scores_by_lab_user(lab_id, user_id)
    rows = result.data or []

    by_day: dict[str, dict[str, Any]] = {}
    for row in rows:
        if row.get("role") != "reviewer":
            continue
        day = _date_str(row.get("created_at"))
        by_day.setdefault(day, {"date": day, "reviewer": 0})
        by_day[day]["reviewer"] += row.get("points") or 0

    return sorted(by_day.values(), key=lambda item: item["date"])


def get_lab_activity_timeseries(lab_id: str):
    result = repository.list_scores_by_lab(lab_id)
    rows = result.data or []

    daily_points: dict[str, int] = {}
    for row in rows:
        day = _date_str(row.get("created_at"))
        daily_points[day] = daily_points.get(day, 0) + (row.get("points") or 0)

    return [{"date": day, "points": points} for day, points in sorted(daily_points.items())]


def get_lab_activity(lab_id: str):
    result = repository.list_recent_scores_by_lab(lab_id)
    rows = result.data or []

    return [
        {
            "user_id": row.get("user_id"),
            "points": row.get("points"),
            "reason": row.get("reason"),
            "source": row.get("source") or "human",
            "created_at": row.get("created_at"),
        }
        for row in rows
    ]


# ---------------------------------------------------------------------------
# Reviewer analytics — single source of truth
# ---------------------------------------------------------------------------


def get_review_heatmap(lab_id: str, actor: User) -> list[ReviewHeatmapItem]:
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


def get_reviewer_leaderboard(
    lab_id: str, actor: User
) -> list[ReviewerLeaderboardItem]:
    _require_lab_member(lab_id, actor)

    rating_rows = repository.list_ratings_for_lab(lab_id)
    completed_rows = repository.list_completed_reviews_for_lab(lab_id)

    by_user_rating: dict[str, list[float]] = {}
    user_info: dict[str, dict[str, Any]] = {}
    for row in rating_rows:
        paper_reviewer = row.get("paper_reviewers") or {}
        user_id = paper_reviewer.get("user_id")
        if not user_id:
            continue
        by_user_rating.setdefault(user_id, []).append(_rating_average(row))
        users = paper_reviewer.get("users") or {}
        user_info.setdefault(user_id, users | {"id": user_id})

    completed_counts: dict[str, int] = {}
    for row in completed_rows:
        user_id = row.get("user_id")
        if not user_id:
            continue
        completed_counts[user_id] = completed_counts.get(user_id, 0) + 1
        user_info.setdefault(user_id, (row.get("users") or {}) | {"id": user_id})

    items: list[ReviewerLeaderboardItem] = []
    for user_id, info in user_info.items():
        ratings = by_user_rating.get(user_id, [])
        average = (sum(ratings) / len(ratings)) if ratings else 0.0
        items.append(
            ReviewerLeaderboardItem(
                user=_user_brief(info),
                average_rating=round(average, 2),
                rating_count=len(ratings),
                completed_review_count=completed_counts.get(user_id, 0),
            )
        )

    items.sort(
        key=lambda item: (
            -item.average_rating,
            -item.rating_count,
            -item.completed_review_count,
            item.user.display_name.lower(),
        )
    )
    return items


def get_reviewer_review_detail(
    lab_id: str, user_id: str, actor: User
) -> ReviewerDetailOut:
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
        if row.get("user_id") != user_id:
            continue
        completed_count += 1
        if not user_info:
            user_info = (row.get("users") or {}) | {"id": user_id}

    if not user_info:
        user_row = repository.get_user(user_id)
        if not user_row:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Reviewer not found")
        user_info = user_row

    raters_lookup = {user["id"]: user for user in repository.list_users(rater_ids)}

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

    details.sort(key=lambda detail: detail.created_at, reverse=True)
    rating_values = [detail.average_score for detail in details]
    average_rating = (sum(rating_values) / len(rating_values)) if rating_values else 0.0

    return ReviewerDetailOut(
        user=_user_brief(user_info),
        average_rating=round(average_rating, 2),
        rating_count=len(rating_values),
        completed_review_count=completed_count,
        ratings=details,
    )


def get_reviewer_score_timeseries(
    lab_id: str, user_id: str, actor: User
) -> list[ReviewerScoreTimeseriesItem]:
    _require_lab_member(lab_id, actor)

    rating_rows = repository.list_ratings_for_lab(lab_id)
    by_day: dict[str, list[float]] = {}
    for row in rating_rows:
        paper_reviewer = row.get("paper_reviewers") or {}
        if paper_reviewer.get("user_id") != user_id:
            continue
        day = _date_str(row.get("created_at"))
        if not day:
            continue
        by_day.setdefault(day, []).append(_rating_average(row))

    return [
        ReviewerScoreTimeseriesItem(
            date=day,
            average_rating=round(sum(values) / len(values), 2),
            rating_count=len(values),
        )
        for day, values in sorted(by_day.items())
    ]


def get_reviewer_stats(lab_id: str, user_id: str, actor: User) -> ReviewerStats:
    _require_lab_member(lab_id, actor)
    assignments = repository.list_reviewer_assignments_for_lab(lab_id, user_id)

    on_time = 0
    missed = 0
    pending = 0
    for assignment in assignments:
        status_value = assignment.get("status")
        if status_value == "COMPLETED":
            completed_at = _parse_dt(assignment.get("completed_at"))
            deadline = _parse_dt(assignment.get("deadline"))
            if completed_at and deadline:
                if completed_at.date() <= deadline.date():
                    on_time += 1
                else:
                    missed += 1
        elif status_value in {"PENDING", "RESCHEDULED"}:
            pending += 1

    return ReviewerStats(on_time=on_time, missed=missed, pending=pending)


def get_reviewer_performance_stats(
    lab_id: str, user_id: str, actor: User
) -> ReviewerPerformanceStats:
    _require_lab_member(lab_id, actor)
    assignments = repository.list_reviewer_assignments_for_lab(lab_id, user_id)
    ratings = repository.list_ratings_for_lab(lab_id)

    return ReviewerPerformanceStats(
        overall=_assignment_period_summary(assignments, ratings, user_id, "overall"),
        monthly=_assignment_period_summary(assignments, ratings, user_id, "monthly"),
        yearly=_assignment_period_summary(assignments, ratings, user_id, "yearly"),
    )
