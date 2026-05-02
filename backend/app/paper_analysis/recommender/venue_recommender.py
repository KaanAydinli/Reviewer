from __future__ import annotations

import json
import logging
from dataclasses import dataclass, field

from ..llm_client import LLMClient, make_llm_client
from .constants import RECOMMENDER_MAX_ATTEMPTS, VENUE_RECOMMENDATION_COUNT, VENUE_RECOMMENDER_MAX_OUTPUT_TOKENS

logger = logging.getLogger(__name__)


@dataclass
class VenueOption:
    id: int
    name: str
    description: str | None
    has_template: bool


@dataclass
class VenueRecommendationItem:
    venue_id: int | None
    name: str
    description: str | None
    reason: str
    has_template: bool
    template_url: str | None = None


class VenueRecommender:
    def __init__(self, client: LLMClient | None = None) -> None:
        self._client = client or make_llm_client()

    def recommend(
        self,
        content_snippet: str,
        options: list[VenueOption],
        current_venue_name: str | None = None,
        current_venue_description: str | None = None,
    ) -> list[VenueRecommendationItem]:
        prompt = _build_prompt(
            content_snippet, options,
            current_venue_name=current_venue_name,
            current_venue_description=current_venue_description,
        )
        id_map = {o.id: o for o in options}
        last_error: Exception | None = None

        for _ in range(RECOMMENDER_MAX_ATTEMPTS):
            try:
                raw = self._client.complete(prompt, max_tokens=VENUE_RECOMMENDER_MAX_OUTPUT_TOKENS)
                cleaned = raw.strip().lstrip("```json").lstrip("```").rstrip("```").strip()
                parsed = json.loads(cleaned)
                items = parsed.get("recommendations", [])
                if not isinstance(items, list):
                    raise ValueError("recommendations must be a list")

                results: list[VenueRecommendationItem] = []
                for item in items[:VENUE_RECOMMENDATION_COUNT]:
                    venue_id = item.get("venue_id")
                    reason = item.get("reason", "").strip()
                    if venue_id is not None:
                        opt = id_map.get(int(venue_id))
                        if not opt:
                            continue
                        results.append(VenueRecommendationItem(
                            venue_id=opt.id,
                            name=opt.name,
                            description=opt.description,
                            reason=reason,
                            has_template=opt.has_template,
                        ))
                    else:
                        name = item.get("name", "").strip()
                        if not name:
                            continue
                        results.append(VenueRecommendationItem(
                            venue_id=None,
                            name=name,
                            description=None,
                            reason=reason,
                            has_template=False,
                        ))
                return results
            except Exception as exc:
                last_error = exc

        logger.warning("VenueRecommender failed after %d attempts: %s", RECOMMENDER_MAX_ATTEMPTS, last_error)
        return []


def _build_prompt(
    content_snippet: str,
    options: list[VenueOption],
    current_venue_name: str | None,
    current_venue_description: str | None,
) -> str:
    venue_lines = "\n".join(
        f'- id={o.id}: {o.name} — {o.description or "No description."}'
        for o in options
    )

    current_block = ""
    if current_venue_name:
        desc = current_venue_description or "No description available."
        current_block = (
            f"\nThe paper is currently targeting: {current_venue_name}\n"
            f"Current venue description: {desc}\n"
            f"Do NOT include this venue in your recommendations — suggest alternatives.\n"
        )

    return f"""\
You are recommending academic venues for a paper based on its content.

Available venues in our system (use these when they are a good fit):
{venue_lines}
{current_block}
Paper content:
{content_snippet}

Return exactly {VENUE_RECOMMENDATION_COUNT} venue recommendations. Prioritise venues from the list above when they \
are a good fit. If fewer than {VENUE_RECOMMENDATION_COUNT} are a good fit, fill remaining slots with well-known \
external venues not in the list (use venue_id: null and provide the venue name).

Respond with ONLY a valid JSON object — no prose, no markdown fences:
{{
  "recommendations": [
    {{"venue_id": <int or null>, "name": "<venue name>", "reason": "<one sentence>"}},
    {{"venue_id": <int or null>, "name": "<venue name>", "reason": "<one sentence>"}},
    {{"venue_id": <int or null>, "name": "<venue name>", "reason": "<one sentence>"}}
  ]
}}
"""
