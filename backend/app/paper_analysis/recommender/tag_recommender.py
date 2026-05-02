from __future__ import annotations

import json
import logging
from dataclasses import dataclass

from ..llm_client import LLMClient, make_llm_client
from .constants import RECOMMENDER_MAX_ATTEMPTS, RECOMMENDER_MAX_OUTPUT_TOKENS
from .validators import validate_tag_output

logger = logging.getLogger(__name__)


@dataclass
class TagRecommendation:
    tag_slug: str
    tag_id: int
    tag_name: str
    reason: str


@dataclass
class TagOption:
    id: int
    slug: str
    name: str
    description: str


class TagRecommender:
    def __init__(self, client: LLMClient | None = None) -> None:
        self._client = client or make_llm_client()

    def recommend(self, content_snippet: str, options: list[TagOption]) -> TagRecommendation | None:
        if not options:
            return None

        prompt = _build_prompt(content_snippet, options)
        slug_map = {o.slug: o for o in options}
        last_error: Exception | None = None

        for _ in range(RECOMMENDER_MAX_ATTEMPTS):
            try:
                raw = self._client.complete(prompt, max_tokens=RECOMMENDER_MAX_OUTPUT_TOKENS)
                cleaned = raw.strip().lstrip("```json").lstrip("```").rstrip("```").strip()
                parsed = json.loads(cleaned)
                slug, reason = validate_tag_output(parsed, list(slug_map))
                opt = slug_map[slug]
                return TagRecommendation(
                    tag_slug=opt.slug,
                    tag_id=opt.id,
                    tag_name=opt.name,
                    reason=reason,
                )
            except Exception as exc:
                last_error = exc

        logger.warning("TagRecommender failed after %d attempts: %s", RECOMMENDER_MAX_ATTEMPTS, last_error)
        return None


def _build_prompt(content_snippet: str, options: list[TagOption]) -> str:
    tag_lines = "\n".join(
        f'- {o.slug}: {o.name} — {o.description}' for o in options
    )
    return f"""\
You are classifying an academic paper based on a short content excerpt.

Available tags (slug: name — description):
{tag_lines}

Paper content:
{content_snippet}

Choose the single most appropriate tag for this paper.
Respond with ONLY a valid JSON object — no prose, no markdown fences:
{{"tag_slug": "<slug>", "reason": "<one sentence explaining why>"}}
"""
