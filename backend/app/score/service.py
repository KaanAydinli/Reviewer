from .model import Score
from datetime import datetime

from app.db.score_repository import (
    insert_score,
    list_recent_scores_by_lab,
    list_scores_by_lab,
    list_scores_by_lab_user,
    list_scores_by_user,
    get_reviewer_assignments,
)


def _date_str(value):
    if isinstance(value, datetime):
        return value.date().isoformat()
    if isinstance(value, str):
        return value[:10]
    return ""

def seed_mock_data():
    # Supabase-backed flow does not require local seeding on startup.
    return

def add_score(lab_id: str, user_id: str, points: int, reason: str):
    # Score system is reviewer-only.
    result = insert_score(
        lab_id=lab_id,
        user_id=user_id,
        role="reviewer",
        points=points,
        reason=reason,
    )
    if result.data:
        return result.data[0]
    return Score.create(lab_id, user_id, "reviewer", points, reason).model_dump()


def get_user_score(user_id: str):
    result = list_scores_by_user(user_id)
    rows = result.data or []
    return sum((row.get("points") or 0) for row in rows)


def get_lab_leaderboard(lab_id: str):
    result = list_scores_by_lab(lab_id)
    rows = result.data or []

    reviewer_scores = {}

    for row in rows:
        s = dict(row)
        if s.get("role") == "reviewer":
            reviewer_scores[s["user_id"]] = reviewer_scores.get(s["user_id"], 0) + s["points"]

    def sort_scores(scores):
        return sorted(
            [{"user_id": k, "score": v} for k, v in scores.items()],
            key=lambda x: x["score"],
            reverse=True
        )

    return {"reviewers": sort_scores(reviewer_scores)}

def get_lab_heatmap(lab_id: str):
    result = list_scores_by_lab(lab_id)
    rows = result.data or []

    daily_points = {}
    for row in rows:
        day = _date_str(row.get("created_at"))
        daily_points[day] = daily_points.get(day, 0) + (row.get("points") or 0)

    return [
        {"date": day, "count": points}
        for day, points in sorted(daily_points.items())
    ]

def get_user_role_timeseries(lab_id: str, user_id: str):
    result = list_scores_by_lab_user(lab_id, user_id)
    rows = result.data or []

    data = {}
    for row in rows:
        if row.get("role") != "reviewer":
            continue
        d = _date_str(row.get("created_at"))
        if d not in data:
            data[d] = {"date": d, "reviewer": 0}
        data[d]["reviewer"] += row.get("points") or 0

    return sorted(data.values(), key=lambda x: x["date"])

def get_lab_activity_timeseries(lab_id: str):
    result = list_scores_by_lab(lab_id)
    rows = result.data or []

    daily_points = {}
    for row in rows:
        day = _date_str(row.get("created_at"))
        daily_points[day] = daily_points.get(day, 0) + (row.get("points") or 0)

    return [
        {"date": day, "points": points}
        for day, points in sorted(daily_points.items())
    ]

def get_reviewer_stats(lab_id: str, user_id: str):
    result = get_reviewer_assignments(lab_id, user_id)
    rows = result.data or [] if hasattr(result, "data") else result.get("data") or []

    on_time = 0
    missed = 0
    pending = 0

    from datetime import date
    today = date.today().isoformat()

    for row in rows:
        status = (row.get("status") or "").upper()
        deadline = (row.get("deadline") or "")[:10]
        completed_at = (row.get("completed_at") or "")[:10]

        if status == "COMPLETED":
            if deadline and completed_at and completed_at <= deadline:
                on_time += 1
            else:
                missed += 1
        elif status in ("DECLINED", "RESCHEDULED"):
            missed += 1
        else:
            if deadline and today > deadline:
                missed += 1
            else:
                pending += 1

    return {"on_time": on_time, "missed": missed, "pending": pending}


def get_lab_activity(lab_id: str):
    result = list_recent_scores_by_lab(lab_id)
    rows = result.data or []

    return [
        {
            "user_id": row.get("user_id"),
            "points": row.get("points"),
            "reason": row.get("reason"),
            "created_at": row.get("created_at"),
        }
        for row in rows
    ]
