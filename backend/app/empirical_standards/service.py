"""Business logic for the empirical-standards quality checklist."""
from __future__ import annotations

import logging
import threading
import uuid
from datetime import datetime
from typing import Any

from fastapi import HTTPException, status

from app.auth.auth_model import User
from app.db import paper_repository as paper_repo

from . import ai_filler, repository
from .schema import (
    AnswerOut,
    ChecklistOut,
    QuestionOut,
    StandardOut,
)

log = logging.getLogger(__name__)


# ---- Helpers --------------------------------------------------------------


def _load_paper_or_404(paper_id: str) -> dict[str, Any]:
    paper = paper_repo.get_paper(paper_id)
    if not paper:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Paper not found")
    return paper


def _assert_lab_member(paper: dict[str, Any], actor: User) -> None:
    lab_id = paper.get("lab_id")
    if not lab_id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Paper has no lab")
    if str(actor.id) not in {str(uid) for uid in paper_repo.list_lab_user_ids(str(lab_id))}:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Not a lab member")


def _is_paper_author(paper_id: str, actor: User) -> bool:
    author_ids = paper_repo.list_paper_author_ids(paper_id)
    return str(actor.id) in {str(a) for a in author_ids}


def _is_paper_host(paper: dict[str, Any], actor: User) -> bool:
    lab = paper_repo.get_lab(str(paper["lab_id"]))
    return bool(lab and str(lab.get("host_id")) == str(actor.id))


def _build_paper_context(paper: dict[str, Any]) -> str:
    title = paper.get("title") or ""
    parts: list[str] = []
    if title:
        parts.append(f"Title: {title}")

    parsed = _fetch_parsed_content(str(paper["id"]))
    if parsed is not None:
        if parsed.title and not title:
            parts.append(f"Title: {parsed.title}")
        if parsed.abstract:
            parts.append(f"Abstract:\n{parsed.abstract}")
        if parsed.section_names:
            parts.append("Sections: " + ", ".join(parsed.section_names))
        if parsed.content_snippet:
            parts.append(f"Content:\n{parsed.content_snippet}")
    else:
        overleaf_url = paper.get("overleaf_url") or ""
        if overleaf_url:
            parts.append(f"Overleaf URL: {overleaf_url}")

    author_ids = paper_repo.list_paper_author_ids(paper["id"])
    if author_ids:
        parts.append(f"Author count: {len(author_ids)}")
    return "\n".join(parts)


def _fetch_parsed_content(paper_id: str):
    """Pull title/abstract/snippet/sections from the cached Overleaf clone.

    The paper_analysis layer already clones every paper for citation/format
    checks, so this normally hits a warm clone. Returns None on any failure
    so the caller can fall back to a minimal context.
    """
    try:
        from app.paper_analysis.database.base import get_session_factory
        from app.paper_analysis.services import parse_service
    except Exception as exc:  # pragma: no cover — defensive import guard
        log.warning("paper_analysis import failed: %s", exc)
        return None

    try:
        pid = uuid.UUID(paper_id)
    except (TypeError, ValueError):
        return None

    db = get_session_factory()()
    try:
        return parse_service.parse_paper(db, pid)
    except Exception as exc:
        log.warning("parse_paper failed for %s: %s", paper_id, exc)
        return None
    finally:
        db.close()


# ---- Public API -----------------------------------------------------------


def list_standards() -> list[StandardOut]:
    rows = repository.list_standards()
    if not rows:
        return []
    counts = _question_counts([r["id"] for r in rows])
    return [
        StandardOut(
            id=r["id"],
            slug=r["slug"],
            name=r["name"],
            description=r.get("description") or "",
            source_url=r.get("source_url"),
            question_count=counts.get(r["id"], 0),
        )
        for r in rows
    ]


def _question_counts(standard_ids: list[str]) -> dict[str, int]:
    if not standard_ids:
        return {}
    questions = repository.list_questions_for_standards(standard_ids)
    out: dict[str, int] = {}
    for q in questions:
        sid = q["standard_id"]
        out[sid] = out.get(sid, 0) + 1
    return out


def get_checklist(paper_id: str, actor: User) -> ChecklistOut:
    paper = _load_paper_or_404(paper_id)
    _assert_lab_member(paper, actor)

    cl = repository.get_checklist(paper_id) or {
        "paper_id": paper_id,
        "standard_ids": [],
        "ai_filled_at": None,
        "ai_error": None,
    }
    standard_ids = list(cl.get("standard_ids") or [])

    questions = repository.list_questions_for_standards(standard_ids)
    answers = repository.list_answers(paper_id)

    standards_by_id = {
        s["id"]: s for s in repository.get_standards_by_ids(standard_ids)
    }

    qout = [
        QuestionOut(
            id=q["id"],
            standard_id=q["standard_id"],
            standard_name=standards_by_id.get(q["standard_id"], {}).get("name", ""),
            standard_slug=standards_by_id.get(q["standard_id"], {}).get("slug", ""),
            category=q["category"],
            prompt=q["prompt"],
            order_index=q.get("order_index") or 0,
        )
        for q in questions
    ]

    aout = [
        AnswerOut(
            question_id=a["question_id"],
            answer=bool(a["answer"]),
            edited_by_author=bool(a.get("edited_by_author")),
        )
        for a in answers
    ]

    return ChecklistOut(
        paper_id=paper_id,
        standard_ids=standard_ids,
        ai_filled_at=cl.get("ai_filled_at"),
        ai_error=cl.get("ai_error"),
        questions=qout,
        answers=aout,
    )


def select_standards(
    paper_id: str, actor: User, *, standard_ids: list[str]
) -> ChecklistOut:
    paper = _load_paper_or_404(paper_id)
    _assert_lab_member(paper, actor)

    if not (_is_paper_author(paper_id, actor) or _is_paper_host(paper, actor)):
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            "Only authors or the lab host can select standards",
        )

    # Validate every id exists.
    if standard_ids:
        existing = repository.get_standards_by_ids(standard_ids)
        if len(existing) != len(set(standard_ids)):
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST, "Unknown standard id in payload"
            )

    repository.upsert_checklist(
        paper_id, standard_ids=list(set(standard_ids)), ai_error=""
    )

    # Wipe any previous answers so AI auto-fill starts from a clean slate.
    repository.delete_answers_for_paper(paper_id)

    # Kick off AI fill in a background thread; the endpoint returns
    # immediately so the UI can render an "AI filling…" state.
    threading.Thread(
        target=_run_ai_fill_safe, args=(paper_id,), daemon=True
    ).start()

    return get_checklist(paper_id, actor)


def update_answers(
    paper_id: str,
    actor: User,
    *,
    answers: list[dict[str, Any]],
) -> ChecklistOut:
    paper = _load_paper_or_404(paper_id)
    _assert_lab_member(paper, actor)

    if not (_is_paper_author(paper_id, actor) or _is_paper_host(paper, actor)):
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            "Only authors or the lab host can edit checklist answers",
        )

    rows = []
    now = datetime.utcnow().isoformat()
    for a in answers:
        rows.append(
            {
                "paper_id": paper_id,
                "question_id": str(a["question_id"]),
                "answer": bool(a.get("answer")),
                "edited_by_author": True,
                "updated_at": now,
            }
        )
    repository.upsert_answers(rows)
    return get_checklist(paper_id, actor)


def trigger_ai_fill(paper_id: str, actor: User) -> ChecklistOut:
    paper = _load_paper_or_404(paper_id)
    _assert_lab_member(paper, actor)
    if not (_is_paper_author(paper_id, actor) or _is_paper_host(paper, actor)):
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            "Only authors or the lab host can trigger AI auto-fill",
        )
    threading.Thread(
        target=_run_ai_fill_safe, args=(paper_id,), daemon=True
    ).start()
    return get_checklist(paper_id, actor)


# ---- AI fill --------------------------------------------------------------


def _run_ai_fill_safe(paper_id: str) -> None:
    try:
        run_ai_fill(paper_id)
    except Exception as exc:  # pragma: no cover — defensive
        log.exception("AI fill crashed for paper %s", paper_id)
        try:
            repository.upsert_checklist(paper_id, ai_error=str(exc))
        except Exception:
            pass


def run_ai_fill(paper_id: str) -> None:
    paper = paper_repo.get_paper(paper_id)
    if not paper:
        return
    cl = repository.get_checklist(paper_id)
    if not cl:
        return
    standard_ids = list(cl.get("standard_ids") or [])
    questions = repository.list_questions_for_standards(standard_ids)
    if not questions:
        repository.upsert_checklist(
            paper_id,
            ai_filled_at=datetime.utcnow().isoformat(),
            ai_error="",
        )
        return

    paper_context = _build_paper_context(paper)
    try:
        yes_indices = ai_filler.answer_yes_indices(paper_context, questions)
    except Exception as exc:
        log.warning("AI fill failed for paper %s: %s", paper_id, exc)
        repository.upsert_checklist(paper_id, ai_error=str(exc))
        return

    now = datetime.utcnow().isoformat()
    rows = []
    for idx, q in enumerate(questions):
        rows.append(
            {
                "paper_id": paper_id,
                "question_id": q["id"],
                "answer": idx in yes_indices,
                "edited_by_author": False,
                "updated_at": now,
            }
        )
    repository.upsert_answers(rows)
    repository.upsert_checklist(
        paper_id, ai_filled_at=now, ai_error=""
    )
