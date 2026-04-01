from .model import Score
from datetime import datetime, timezone, timedelta
from uuid import uuid4

score_db = []

#  MOCK DATA 
import random

def seed_mock_data():
    if score_db:
        return

    users = ["abc", "a15"]

    for u in users:
        for i in range(10):
            date = datetime.now(timezone.utc) - timedelta(days=10 - i)

            #  bazı günler hiç activity yok
            if random.random() < 0.2:
                continue

            #  AUTHOR (random)
            score_db.append(
                Score(
                    id=str(uuid4()),
                    lab_id="test",
                    user_id=u,
                    role="author",
                    points=random.randint(3, 15),
                    reason="author work",
                    created_at=date
                )
            )

            #  REVIEWER (random farklı pattern)
            if random.random() < 0.8:
                score_db.append(
                    Score(
                        id=str(uuid4()),
                        lab_id="test",
                        user_id=u,
                        role="reviewer",
                        points=random.randint(5, 20),
                        reason="review work",
                        created_at=date
                    )
                )
                
def add_score(lab_id: str, user_id: str, role: str, points: int, reason: str):
    score = Score.create(lab_id, user_id, role, points, reason)
    score_db.append(score)
    return score



def get_user_score(user_id: str):
    return sum(s.points for s in score_db if s.user_id == user_id)


def get_lab_leaderboard(lab_id: str):
    author_scores = {}
    reviewer_scores = {}

    for s in score_db:
        if s.lab_id != lab_id:
            continue

        if s.role == "author":
            author_scores[s.user_id] = author_scores.get(s.user_id, 0) + s.points

        elif s.role == "reviewer":
            reviewer_scores[s.user_id] = reviewer_scores.get(s.user_id, 0) + s.points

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
    result = {}

    for s in score_db:
        if s.lab_id != lab_id:
            continue

        date = s.created_at.date().isoformat()
        result[date] = result.get(date, 0) + s.points

    return [
        {"date": k, "count": v}
        for k, v in sorted(result.items())
    ]
    
def get_user_role_timeseries(lab_id: str, user_id: str):
    author = {}
    reviewer = {}

    for s in score_db:
        if s.lab_id != lab_id or s.user_id != user_id:
            continue

        date = s.created_at.date().isoformat()

        if s.role == "author":
            author[date] = author.get(date, 0) + s.points

        elif s.role == "reviewer":
            reviewer[date] = reviewer.get(date, 0) + s.points

    all_dates = sorted(set(author.keys()) | set(reviewer.keys()))

    return [
        {
            "date": d,
            "author": author.get(d, 0),
            "reviewer": reviewer.get(d, 0),
        }
        for d in all_dates
    ]

def get_lab_activity_timeseries(lab_id: str):
    result = {}

    for s in score_db:
        if s.lab_id != lab_id:
            continue

        date = s.created_at.date().isoformat()
        result[date] = result.get(date, 0) + s.points

    return [
        {"date": k, "points": v}
        for k, v in sorted(result.items())
    ]
    
def get_lab_activity(lab_id: str):
    return sorted(
        [
            {
                "user_id": s.user_id,
                "points": s.points,
                "reason": s.reason,
                "created_at": s.created_at.isoformat(),
            }
            for s in score_db if s.lab_id == lab_id
        ],
        key=lambda x: x["created_at"],
        reverse=True
    )