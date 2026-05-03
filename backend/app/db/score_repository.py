from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Iterable

from app.db.db import db_call, supabase
from app.db import paper_repository as paper_repo


@dataclass
class QueryResult:
    data: list[dict[str, Any]]


# ---------------------------------------------------------------------------
# Legacy score-table access
# ---------------------------------------------------------------------------


def insert_score(
    lab_id: str,
    user_id: str,
    role: str,
    points: int,
    reason: str,
    source: str = "human",
):
    return db_call(
        lambda: supabase.table("scores")
        .insert(
            {
                "lab_id": lab_id,
                "user_id": user_id,
                "role": role,
                "points": points,
                "reason": reason,
                "source": source,
            }
        )
        .execute()
    )


def upsert_rating_score(
    *,
    lab_id: str,
    paper_id: str,
    reviewer_id: str,
    reviewer_user_id: str,
    rater_id: str,
    rating: int,
    quality_score: int,
    quantity_score: int,
    timeliness_score: int,
    reason: str | None,
    round_: int,
    source: str = "human",
):
    payload = {
        "lab_id": lab_id,
        "paper_id": paper_id,
        "reviewer_id": reviewer_id,
        "rater_id": rater_id,
        "user_id": reviewer_user_id,
        "role": "reviewer",
        "points": rating,
        "rating": rating,
        "reason": (reason or "Review rating").strip() or "Review rating",
        "round": round_,
        "quality_score": quality_score,
        "quantity_score": quantity_score,
        "timeliness_score": timeliness_score,
        "source": source,
    }
    return db_call(
        lambda: supabase.table("scores")
        .upsert(payload, on_conflict="reviewer_id,rater_id,round,source")
        .execute()
    )


def list_scores_by_lab(lab_id: str):
    return db_call(
        lambda: supabase.table("scores").select("*").eq("lab_id", lab_id).execute()
    )


def list_scores_by_user(user_id: str):
    return db_call(
        lambda: supabase.table("scores").select("*").eq("user_id", user_id).execute()
    )


def list_scores_by_lab_user(lab_id: str, user_id: str):
    return db_call(
        lambda: supabase.table("scores")
        .select("*")
        .eq("lab_id", lab_id)
        .eq("user_id", user_id)
        .execute()
    )


def list_recent_scores_by_lab(lab_id: str, limit: int = 100):
    return db_call(
        lambda: supabase.table("scores")
        .select("*")
        .eq("lab_id", lab_id)
        .order("created_at", desc=True)
        .limit(limit)
        .execute()
    )


def delete_scores_by_lab(lab_id: str):
    return db_call(
        lambda: supabase.table("scores").delete().eq("lab_id", lab_id).execute()
    )


# ---------------------------------------------------------------------------
# Reviewer analytics (review_ratings + paper_reviewers)
# ---------------------------------------------------------------------------


def list_reviewer_assignments_for_lab(lab_id: str, user_id: str) -> list[dict[str, Any]]:
    paper_rows = (
        db_call(lambda: supabase.table("papers").select("id").eq("lab_id", lab_id).execute()).data
        or []
    )
    paper_ids = [row["id"] for row in paper_rows]
    if not paper_ids:
        return []

    res = db_call(
        lambda: supabase.table("paper_reviewers")
        .select("id, paper_id, user_id, status, deadline, assigned_at, completed_at")
        .eq("user_id", user_id)
        .in_("paper_id", paper_ids)
        .execute()
    )
    return res.data or []


def get_reviewer_assignments(lab_id: str, user_id: str):
    """Backward-compatible wrapper around the old result-shape."""
    return QueryResult(data=list_reviewer_assignments_for_lab(lab_id, user_id))


def list_completed_reviews_for_lab(lab_id: str) -> list[dict[str, Any]]:
    return paper_repo.list_completed_reviews_for_lab(lab_id)


def list_ratings_for_lab(lab_id: str) -> list[dict[str, Any]]:
    res = db_call(
        lambda: supabase.table("scores")
        .select(
            "id, paper_id, reviewer_id, rater_id, rating, quality_score, quantity_score, "
            "timeliness_score, reason, round, created_at, user_id, source"
        )
        .eq("lab_id", lab_id)
        .eq("role", "reviewer")
        .not_.is_("reviewer_id", "null")
        .order("created_at", desc=True)
        .execute()
    )
    rows = res.data or []
    if not rows:
        return []

    paper_ids = {row["paper_id"] for row in rows if row.get("paper_id")}
    reviewer_user_ids = {row["user_id"] for row in rows if row.get("user_id")}
    rater_ids = {row["rater_id"] for row in rows if row.get("rater_id")}

    title_by_paper: dict[str, str] = {}
    if paper_ids:
        papers_res = db_call(
            lambda: supabase.table("papers")
            .select("id, title")
            .in_("id", list(paper_ids))
            .execute()
        )
        title_by_paper = {
            row["id"]: row.get("title") or "" for row in (papers_res.data or [])
        }

    user_lookup = {
        user["id"]: user
        for user in paper_repo.list_users(reviewer_user_ids | rater_ids)
    }

    normalized: list[dict[str, Any]] = []
    for row in rows:
        reviewer_user_id = row.get("user_id")
        normalized.append(
            {
                "id": row["id"],
                "paper_id": row.get("paper_id"),
                "reviewer_id": row.get("reviewer_id"),
                "rater_id": row.get("rater_id"),
                "rating": row.get("rating"),
                "quality_score": row.get("quality_score"),
                "quantity_score": row.get("quantity_score"),
                "timeliness_score": row.get("timeliness_score"),
                "reason_text": row.get("reason"),
                "round": row.get("round"),
                "created_at": row.get("created_at"),
                "paper_title": title_by_paper.get(row.get("paper_id"), ""),
                "paper_reviewers": {
                    "user_id": reviewer_user_id,
                    "users": user_lookup.get(reviewer_user_id, {}),
                },
            }
        )
    return normalized


def get_lab(lab_id: str) -> dict[str, Any] | None:
    return paper_repo.get_lab(lab_id)


def list_lab_user_ids(lab_id: str) -> list[str]:
    return paper_repo.list_lab_user_ids(lab_id)


def get_user(user_id: str) -> dict[str, Any] | None:
    return paper_repo.get_user(user_id)


def list_users(user_ids: Iterable[str]) -> list[dict[str, Any]]:
    return paper_repo.list_users(user_ids)
