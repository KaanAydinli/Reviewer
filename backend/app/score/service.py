from .model import Score
from datetime import datetime

from app.db.score_repository import (
    insert_score,
    list_recent_scores_by_lab,
    list_scores_by_lab,
    list_scores_by_lab_user,
    list_scores_by_user,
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

def add_score(lab_id: str, user_id: str, role: str, points: int, reason: str):
    result = insert_score(lab_id=lab_id, user_id=user_id, role=role, points=points, reason=reason)
    if result.data:
        return result.data[0]
    return Score.create(lab_id, user_id, role, points, reason).model_dump()


def get_user_score(user_id: str):
    result = list_scores_by_user(user_id)
    rows = result.data or []
    return sum((row.get("points") or 0) for row in rows)


def get_lab_leaderboard(lab_id: str):
    result = list_scores_by_lab(lab_id)
    rows = result.data or []

    author_scores = {}
    reviewer_scores = {}

    for row in rows:
        s = dict(row)
        if s["role"] == "author":
            author_scores[s["user_id"]] = author_scores.get(s["user_id"], 0) + s["points"]
        elif s["role"] == "reviewer":
            reviewer_scores[s["user_id"]] = reviewer_scores.get(s["user_id"], 0) + s["points"]

    def sort_scores(scores):
        return sorted(
            [{"user_id": k, "score": v} for k, v in scores.items()],
            key=lambda x: x["score"],
            reverse=True
        )

    return {
        "authors": sort_scores(author_scores),
        "reviewers": sort_scores(reviewer_scores)
    }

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
        d = _date_str(row.get("created_at"))
        if d not in data:
            data[d] = {"date": d, "author": 0, "reviewer": 0}
        if row.get("role") == "author":
            data[d]["author"] += row.get("points") or 0
        else:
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
