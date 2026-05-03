"""One-shot seeder for SIGSOFT empirical standards.

Reads the bundled ``seed_data.json`` (parsed from acmsigsoft/EmpiricalStandards
on GitHub) and upserts each standard + its questions into Supabase. Safe to
re-run: ``upsert`` keys are ``standards.slug`` and ``questions(standard_id, prompt)``.
"""
from __future__ import annotations

import json
import logging
import os
from pathlib import Path

from . import repository

log = logging.getLogger(__name__)

_SEED_PATH = Path(__file__).with_name("seed_data.json")
_SOURCE_BASE = "https://github.com/acmsigsoft/EmpiricalStandards/blob/master/docs/standards"


def seed_if_empty() -> None:
    """Seed standards + questions if the standards table is empty.

    The check is deliberately coarse — it just looks at how many standards
    are already in the database. This avoids re-issuing hundreds of upserts
    on every backend start.
    """
    try:
        existing = repository.list_standards()
    except Exception as exc:  # pragma: no cover — best-effort
        log.warning("empirical-standards seeder skipped: %s", exc)
        return

    if existing:
        return

    if not _SEED_PATH.exists():
        log.warning("empirical-standards seed file missing: %s", _SEED_PATH)
        return

    data = json.loads(_SEED_PATH.read_text())
    for slug, info in data.items():
        try:
            standard = repository.upsert_standard(
                slug=slug,
                name=info["name"],
                description=info.get("description", ""),
                source_url=f"{_SOURCE_BASE}/{slug}.md",
            )
        except Exception as exc:
            log.warning("failed to upsert standard %s: %s", slug, exc)
            continue

        std_id = standard.get("id")
        if not std_id:
            continue

        rows = []
        for idx, q in enumerate(info.get("questions", [])):
            prompt = q.get("prompt", "").strip()
            if not prompt:
                continue
            rows.append(
                {
                    "standard_id": std_id,
                    "category": q.get("category", "Essential"),
                    "prompt": prompt,
                    "order_index": idx,
                }
            )
        if rows:
            try:
                repository.upsert_questions(rows)
            except Exception as exc:
                log.warning("failed to upsert questions for %s: %s", slug, exc)


def force_reseed() -> None:
    """Re-run the seeder ignoring the empty-table guard. Useful in dev."""
    if not _SEED_PATH.exists():
        return
    data = json.loads(_SEED_PATH.read_text())
    for slug, info in data.items():
        standard = repository.upsert_standard(
            slug=slug,
            name=info["name"],
            description=info.get("description", ""),
            source_url=f"{_SOURCE_BASE}/{slug}.md",
        )
        std_id = standard.get("id")
        if not std_id:
            continue
        rows = []
        for idx, q in enumerate(info.get("questions", [])):
            prompt = q.get("prompt", "").strip()
            if not prompt:
                continue
            rows.append(
                {
                    "standard_id": std_id,
                    "category": q.get("category", "Essential"),
                    "prompt": prompt,
                    "order_index": idx,
                }
            )
        if rows:
            repository.upsert_questions(rows)
