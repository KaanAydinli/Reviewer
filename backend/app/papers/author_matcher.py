"""Deterministic fuzzy matching for scraped authors → lab users.

Uses ``rapidfuzz.fuzz.token_sort_ratio`` with a fixed threshold and a
required margin between the winner and runner-up. Names and email
local parts are normalized via NFKD diacritic stripping + lowercase.
"""
from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass

from rapidfuzz import fuzz

# Threshold and margin chosen empirically: 88 catches "Carlos Garcia"
# vs "Carlos García" but rejects ambiguous matches like
# "John Smith" → "John Smithson". The required 8-point lead over the
# runner-up stops common-name collisions.
DEFAULT_THRESHOLD = 88
DEFAULT_MARGIN = 8


@dataclass(frozen=True)
class CandidateUser:
    user_id: str
    display_name: str
    email: str | None


def normalize(text: str) -> str:
    if not text:
        return ""
    decomposed = unicodedata.normalize("NFKD", text)
    stripped = "".join(c for c in decomposed if not unicodedata.combining(c))
    lowered = stripped.lower()
    collapsed = re.sub(r"\s+", " ", lowered)
    return collapsed.strip()


def _candidate_keys(user: CandidateUser) -> list[str]:
    keys: list[str] = []
    if user.display_name:
        keys.append(normalize(user.display_name))
    if user.email:
        local = user.email.split("@", 1)[0]
        # Replace dots / underscores so "carlos.garcia" → "carlos garcia"
        local = re.sub(r"[._\-]+", " ", local)
        keys.append(normalize(local))
    return [k for k in keys if k]


def match_authors(
    scraped_names: list[str],
    candidates: list[CandidateUser],
    *,
    threshold: int = DEFAULT_THRESHOLD,
    margin: int = DEFAULT_MARGIN,
) -> list[str]:
    """Return a list of user_ids matched from candidates.

    Each scraped name is matched independently. A user can match at most
    one scraped name (highest-scoring scraped name wins). The output is
    deduplicated and order-preserving.
    """
    if not scraped_names or not candidates:
        return []

    scored: list[tuple[int, str, str]] = []  # (score, user_id, normalized name)
    for raw_name in scraped_names:
        norm_name = normalize(raw_name)
        if not norm_name:
            continue
        ranked: list[tuple[int, str]] = []
        for cand in candidates:
            keys = _candidate_keys(cand)
            if not keys:
                continue
            best_for_user = max(fuzz.token_sort_ratio(norm_name, k) for k in keys)
            ranked.append((best_for_user, cand.user_id))

        if not ranked:
            continue
        ranked.sort(key=lambda x: -x[0])
        winner_score, winner_id = ranked[0]
        runner_score = ranked[1][0] if len(ranked) > 1 else 0

        if winner_score < threshold:
            continue
        if (winner_score - runner_score) < margin and len(ranked) > 1:
            # Ambiguous — skip rather than guess
            continue
        scored.append((winner_score, winner_id, norm_name))

    # Resolve user collisions: same user matched multiple scraped names
    # → keep the highest-scoring assignment only.
    by_user: dict[str, int] = {}
    for score, user_id, _ in scored:
        if score > by_user.get(user_id, -1):
            by_user[user_id] = score

    return list(by_user.keys())
