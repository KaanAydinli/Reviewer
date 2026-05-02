from __future__ import annotations

import json
import logging
from dataclasses import dataclass

from ..llm_client import LLMClient, make_llm_client
from ..models.enums import PaperType
from .constants import PAPER_TYPE_DESCRIPTIONS, RECOMMENDER_MAX_ATTEMPTS, RECOMMENDER_MAX_OUTPUT_TOKENS, VALID_PAPER_TYPES

logger = logging.getLogger(__name__)


@dataclass
class VenueContext:
    name: str
    description: str | None


@dataclass
class TypeRecommendation:
    paper_type: str
    reason: str


class TypeRecommender:
    def __init__(self, client: LLMClient | None = None) -> None:
        self._client = client or make_llm_client()

    def recommend(
        self,
        content_snippet: str,
        venue: VenueContext | None = None,
    ) -> TypeRecommendation | None:
        prompt = _build_prompt(content_snippet, venue)
        last_error: Exception | None = None

        for _ in range(RECOMMENDER_MAX_ATTEMPTS):
            try:
                raw = self._client.complete(prompt, max_tokens=RECOMMENDER_MAX_OUTPUT_TOKENS)
                cleaned = raw.strip().lstrip("```json").lstrip("```").rstrip("```").strip()
                parsed = json.loads(cleaned)
                paper_type = parsed.get("paper_type", "").strip().upper()
                reason = parsed.get("reason", "").strip()
                if paper_type not in VALID_PAPER_TYPES:
                    raise ValueError(f"Unknown paper_type {paper_type!r}; valid: {VALID_PAPER_TYPES}")
                return TypeRecommendation(paper_type=paper_type, reason=reason)
            except Exception as exc:
                last_error = exc

        logger.warning("TypeRecommender failed after %d attempts: %s", RECOMMENDER_MAX_ATTEMPTS, last_error)
        return None


def _build_prompt(content_snippet: str, venue: VenueContext | None) -> str:
    type_lines = "\n".join(
        f"- {t.value}: {PAPER_TYPE_DESCRIPTIONS[t]}" for t in PaperType
    )

    venue_block = ""
    if venue:
        desc = venue.description or "No description available."
        venue_block = f"\nTarget venue: {venue.name}\nVenue description: {desc}\n"

    return f"""\
You are classifying the type of an academic paper.

Paper types:
{type_lines}
{venue_block}
Paper content:
{content_snippet}

Choose the single most appropriate paper type.
Respond with ONLY a valid JSON object — no prose, no markdown fences:
{{"paper_type": "<TYPE>", "reason": "<one sentence explaining why>"}}
"""
