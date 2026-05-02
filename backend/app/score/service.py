from .model import Score
from datetime import datetime, date, timezone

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


def _parse_dt(value):
    if isinstance(value, datetime):
        return value
    if isinstance(value, date):
        return datetime(value.year, value.month, value.day, tzinfo=timezone.utc)
    if isinstance(value, str) and value:
        try:
            return datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            try:
                return datetime.fromisoformat(value[:19])
            except ValueError:
                return None
    return None


def _period_start(period: str):
    now = datetime.now(timezone.utc)
    if period == "monthly":
        return datetime(now.year, now.month, 1, tzinfo=timezone.utc)
    if period == "yearly":
        return datetime(now.year, 1, 1, tzinfo=timezone.utc)
    return None


def _in_period(value, period: str) -> bool:
    start = _period_start(period)
    if start is None:
        return True
    dt = _parse_dt(value)
    return bool(dt and dt >= start)


def _assignment_period_summary(assignments, ratings, user_id: str, period: str):
    scoped_assignments = [a for a in assignments if _in_period(a.get("assigned_at"), period)]
    scoped_completed = [a for a in scoped_assignments if a.get("status") == "COMPLETED"]
    scoped_declined = [a for a in scoped_assignments if a.get("status") == "DECLINED"]
    scoped_pending = [a for a in scoped_assignments if a.get("status") == "PENDING"]

    on_time = 0
    delayed = 0
    for assignment in scoped_completed:
        completed_at = _parse_dt(assignment.get("completed_at"))
        deadline = _parse_dt(assignment.get("deadline"))
        if completed_at and deadline:
            if completed_at.date() <= deadline.date():
                on_time += 1
            else:
                delayed += 1

    scoped_ratings = []
    for row in ratings:
        paper_reviewer = row.get("paper_reviewers") or {}
        if paper_reviewer.get("user_id") == user_id and _in_period(row.get("created_at"), period):
            scoped_ratings.append(row)

    average_score = 0.0
    if scoped_ratings:
        score_values = []
        for row in scoped_ratings:
            scores = [row.get("quality_score"), row.get("quantity_score"), row.get("timeliness_score")]
            values = [float(score) for score in scores if score is not None]
            if values:
                score_values.append(sum(values) / len(values))
            elif row.get("rating") is not None:
                score_values.append(float(row.get("rating")))
        if score_values:
            average_score = sum(score_values) / len(score_values)

    total_review_decisions = len(scoped_completed) + len(scoped_declined)
    acceptance_rate = round((len(scoped_completed) / total_review_decisions) * 100, 2) if total_review_decisions else 0.0
    rejection_rate = round((len(scoped_declined) / total_review_decisions) * 100, 2) if total_review_decisions else 0.0
    on_time_rate = round((on_time / len(scoped_completed)) * 100, 2) if scoped_completed else 0.0
    delayed_rate = round((delayed / len(scoped_completed)) * 100, 2) if scoped_completed else 0.0

    return {
        "assigned_count": len(scoped_assignments),
        "completed_count": len(scoped_completed),
        "accepted_count": len(scoped_completed),
        "rejected_count": len(scoped_declined),
        "pending_count": len(scoped_pending),
        "acceptance_rate": acceptance_rate,
        "rejection_rate": rejection_rate,
        "on_time_count": on_time,
        "delayed_count": delayed,
        "on_time_rate": on_time_rate,
        "delayed_rate": delayed_rate,
        "average_score": round(average_score, 2),
    }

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


def get_reviewer_stats(lab_id: str, user_id: str):
    """Get reviewer's deadline compliance stats: on-time, missed, pending"""
    result = get_reviewer_assignments(lab_id, user_id)
    assignments = result.data or []
    
    on_time = 0
    missed = 0
    pending = 0
    
    for a in assignments:
        if a.get("status") == "COMPLETED":
            completed_at = a.get("completed_at")
            deadline = a.get("deadline")
            
            if completed_at and deadline:
                # Parse dates
                if isinstance(completed_at, str):
                    completed_date = datetime.fromisoformat(completed_at.replace('Z', '+00:00')).date()
                else:
                    completed_date = completed_at if isinstance(completed_at, date) else completed_at.date()
                
                if isinstance(deadline, str):
                    deadline_date = datetime.fromisoformat(deadline).date()
                else:
                    deadline_date = deadline if isinstance(deadline, date) else deadline.date()
                
                if completed_date <= deadline_date:
                    on_time += 1
                else:
                    missed += 1
        elif a.get("status") == "PENDING":
            pending += 1
    
    return {
        "on_time": on_time,
        "missed": missed,
        "pending": pending,
    }


def get_reviewer_performance_stats(lab_id: str, user_id: str):
    assignments_result = get_reviewer_assignments(lab_id, user_id)
    assignments = assignments_result.data or []

    from app.db.paper_repository import list_ratings_for_lab

    ratings_result = list_ratings_for_lab(lab_id)
    ratings = ratings_result or []

    return {
        "overall": _assignment_period_summary(assignments, ratings, user_id, "overall"),
        "monthly": _assignment_period_summary(assignments, ratings, user_id, "monthly"),
        "yearly": _assignment_period_summary(assignments, ratings, user_id, "yearly"),
    }
