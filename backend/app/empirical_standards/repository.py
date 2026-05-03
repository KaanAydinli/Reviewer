"""Supabase data-access for the empirical-standards quality checklist."""
from __future__ import annotations

from datetime import datetime
from typing import Any, Iterable

from app.db.db import supabase, db_call


STANDARDS = "empirical_standards"
QUESTIONS = "empirical_standard_questions"
CHECKLISTS = "paper_quality_checklists"
ANSWERS = "paper_quality_checklist_answers"


def _exec(factory):
    return db_call(lambda: factory().execute())


# ---- Standards & questions ------------------------------------------------


def list_standards() -> list[dict[str, Any]]:
    res = _exec(lambda: supabase.table(STANDARDS).select("*").order("name"))
    return res.data or []


def get_standards_by_ids(ids: list[str]) -> list[dict[str, Any]]:
    if not ids:
        return []
    res = _exec(lambda: supabase.table(STANDARDS).select("*").in_("id", ids))
    return res.data or []


def get_standard_by_slug(slug: str) -> dict[str, Any] | None:
    res = _exec(
        lambda: supabase.table(STANDARDS).select("*").eq("slug", slug).limit(1)
    )
    rows = res.data or []
    return rows[0] if rows else None


def upsert_standard(slug: str, name: str, description: str, source_url: str | None) -> dict[str, Any]:
    res = _exec(
        lambda: supabase.table(STANDARDS).upsert(
            {
                "slug": slug,
                "name": name,
                "description": description,
                "source_url": source_url,
            },
            on_conflict="slug",
        )
    )
    rows = res.data or []
    if rows:
        return rows[0]
    return get_standard_by_slug(slug) or {}


def list_questions_for_standards(standard_ids: list[str]) -> list[dict[str, Any]]:
    if not standard_ids:
        return []
    res = _exec(
        lambda: supabase.table(QUESTIONS)
        .select("*")
        .in_("standard_id", standard_ids)
        .order("standard_id")
        .order("order_index")
    )
    return res.data or []


def list_questions_by_ids(ids: list[str]) -> list[dict[str, Any]]:
    if not ids:
        return []
    res = _exec(lambda: supabase.table(QUESTIONS).select("*").in_("id", ids))
    return res.data or []


def upsert_questions(rows: Iterable[dict[str, Any]]) -> None:
    payload = list(rows)
    if not payload:
        return
    _exec(
        lambda: supabase.table(QUESTIONS).upsert(
            payload, on_conflict="standard_id,prompt"
        )
    )


# ---- Per-paper checklist --------------------------------------------------


def get_checklist(paper_id: str) -> dict[str, Any] | None:
    res = _exec(
        lambda: supabase.table(CHECKLISTS).select("*").eq("paper_id", paper_id).limit(1)
    )
    rows = res.data or []
    return rows[0] if rows else None


_UNSET = object()


def upsert_checklist(
    paper_id: str,
    *,
    standard_ids: list[str] | None = None,
    ai_filled_at: Any = _UNSET,
    ai_error: str | None = _UNSET,
) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "paper_id": paper_id,
        "updated_at": datetime.utcnow().isoformat(),
    }
    if standard_ids is not None:
        payload["standard_ids"] = standard_ids
    if ai_filled_at is not _UNSET:
        payload["ai_filled_at"] = ai_filled_at  # None → SQL NULL
    if ai_error is not _UNSET:
        payload["ai_error"] = ai_error
    res = _exec(
        lambda: supabase.table(CHECKLISTS).upsert(payload, on_conflict="paper_id")
    )
    rows = res.data or []
    return rows[0] if rows else (get_checklist(paper_id) or {})


def list_answers(paper_id: str) -> list[dict[str, Any]]:
    res = _exec(
        lambda: supabase.table(ANSWERS).select("*").eq("paper_id", paper_id)
    )
    return res.data or []


def upsert_answers(rows: Iterable[dict[str, Any]]) -> None:
    payload = list(rows)
    if not payload:
        return
    _exec(
        lambda: supabase.table(ANSWERS).upsert(payload, on_conflict="paper_id,question_id")
    )


def delete_answers_for_paper(paper_id: str) -> None:
    _exec(lambda: supabase.table(ANSWERS).delete().eq("paper_id", paper_id))
