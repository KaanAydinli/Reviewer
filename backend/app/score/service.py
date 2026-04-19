from .model import Score
from datetime import datetime, timezone, timedelta
from uuid import uuid4
import random

from app.db import get_db_connection

def seed_mock_data():
    conn = get_db_connection()
    count = conn.execute("SELECT COUNT(*) FROM scores").fetchone()[0]
    if count > 0:
        conn.close()
        return

    users = ["abc", "a15"]

    for u in users:
        for i in range(10):
            date = datetime.now(timezone.utc) - timedelta(days=10 - i)

            #  bazı günler hiç activity yok
            if random.random() < 0.2:
                continue

            #  AUTHOR (random)
            score = Score(
                id=str(uuid4()),
                lab_id="test",
                user_id=u,
                role="author",
                points=random.randint(3, 15),
                reason="author work",
                created_at=date
            )
            conn.execute(
                "INSERT INTO scores (id, lab_id, user_id, role, points, reason, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (score.id, score.lab_id, score.user_id, score.role, score.points, score.reason, score.created_at)
            )

            #  REVIEWER (random farklı pattern)
            if random.random() < 0.8:
                score = Score(
                    id=str(uuid4()),
                    lab_id="test",
                    user_id=u,
                    role="reviewer",
                    points=random.randint(5, 20),
                    reason="review work",
                    created_at=date
                )
                conn.execute(
                    "INSERT INTO scores (id, lab_id, user_id, role, points, reason, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                    (score.id, score.lab_id, score.user_id, score.role, score.points, score.reason, score.created_at)
                )

    conn.commit()
    conn.close()

def add_score(lab_id: str, user_id: str, role: str, points: int, reason: str):
    score = Score.create(lab_id, user_id, role, points, reason)
    conn = get_db_connection()
    conn.execute(
        "INSERT INTO scores (id, lab_id, user_id, role, points, reason, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        (score.id, score.lab_id, score.user_id, score.role, score.points, score.reason, score.created_at)
    )
    conn.commit()
    conn.close()
    return score


def get_user_score(user_id: str):
    conn = get_db_connection()
    row = conn.execute("SELECT SUM(points) FROM scores WHERE user_id = ?", (user_id,)).fetchone()
    conn.close()
    return row[0] or 0


def get_lab_leaderboard(lab_id: str):
    conn = get_db_connection()
    rows = conn.execute("SELECT * FROM scores WHERE lab_id = ?", (lab_id,)).fetchall()
    conn.close()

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
    conn = get_db_connection()
    rows = conn.execute("""
        SELECT date(created_at) as date, SUM(points) as points
        FROM scores WHERE lab_id = ?
        GROUP BY date(created_at)
    """, (lab_id,)).fetchall()
    conn.close()

    return [
        {"date": row["date"], "count": row["points"]}
        for row in rows
    ]

def get_user_role_timeseries(lab_id: str, user_id: str):
    conn = get_db_connection()
    rows = conn.execute("""
        SELECT date(created_at) as date, role, SUM(points) as points
        FROM scores WHERE lab_id = ? AND user_id = ?
        GROUP BY date(created_at), role
    """, (lab_id, user_id)).fetchall()
    conn.close()

    data = {}
    for row in rows:
        d = row["date"]
        if d not in data:
            data[d] = {"date": d, "author": 0, "reviewer": 0}
        if row["role"] == "author":
            data[d]["author"] = row["points"]
        else:
            data[d]["reviewer"] = row["points"]

    return sorted(data.values(), key=lambda x: x["date"])

def get_lab_activity_timeseries(lab_id: str):
    conn = get_db_connection()
    rows = conn.execute("""
        SELECT date(created_at) as date, SUM(points) as points
        FROM scores WHERE lab_id = ?
        GROUP BY date(created_at)
        ORDER BY date(created_at)
    """, (lab_id,)).fetchall()
    conn.close()

    return [
        {"date": row["date"], "points": row["points"]}
        for row in rows
    ]

def get_lab_activity(lab_id: str):
    conn = get_db_connection()
    rows = conn.execute("SELECT * FROM scores WHERE lab_id = ? ORDER BY created_at DESC", (lab_id,)).fetchall()
    conn.close()

    return [
        {
            "user_id": row["user_id"],
            "points": row["points"],
            "reason": row["reason"],
            "created_at": row["created_at"]
        }
        for row in rows
    ]
