from __future__ import annotations

import json
import logging
from dataclasses import dataclass

import httpx

from ..llm_client import LLMClient, make_llm_client
from .constants import RECOMMENDER_MAX_ATTEMPTS, TEMPLATE_URL_MAX_OUTPUT_TOKENS, TEMPLATE_URL_VERIFY_TIMEOUT

logger = logging.getLogger(__name__)


@dataclass
class VenueLinks:
    venue_url: str | None
    template_url: str | None


class TemplateUrlRecommender:
    """
    For an external venue (not in our DB) returns its homepage URL and its
    Overleaf gallery template URL (overleaf.com/latex/templates/...).
    Each URL is HTTP-verified before being returned; unreachable URLs become None.
    """

    def __init__(self, client: LLMClient | None = None) -> None:
        self._client = client or make_llm_client()

    def suggest_links(self, venue_name: str) -> VenueLinks:
        prompt = _build_prompt(venue_name)
        last_error: Exception | None = None

        for _ in range(RECOMMENDER_MAX_ATTEMPTS):
            try:
                raw = self._client.complete(prompt, max_tokens=TEMPLATE_URL_MAX_OUTPUT_TOKENS).strip()
                cleaned = raw.lstrip("```json").lstrip("```").rstrip("```").strip()
                parsed = json.loads(cleaned)
                if not isinstance(parsed, dict):
                    raise ValueError("Expected JSON object")
                venue_url = _extract_url(parsed.get("venue_url"))
                template_url = _extract_url(parsed.get("template_url"))
                return VenueLinks(
                    venue_url=venue_url if venue_url and _is_reachable(venue_url) else None,
                    template_url=template_url if template_url and _is_reachable(template_url) else None,
                )
            except Exception as exc:
                last_error = exc

        logger.warning("TemplateUrlRecommender failed for %r: %s", venue_name, last_error)
        return VenueLinks(venue_url=None, template_url=None)


def _extract_url(value: object) -> str | None:
    if not isinstance(value, str):
        return None
    v = value.strip()
    if v.lower() in {"null", "none", "unknown", ""}:
        return None
    if v.startswith("http://") or v.startswith("https://"):
        return v
    return None


def _is_reachable(url: str) -> bool:
    try:
        with httpx.Client(timeout=TEMPLATE_URL_VERIFY_TIMEOUT, follow_redirects=True) as client:
            response = client.head(url)
            if response.status_code == 405:
                response = client.get(url)
            return response.status_code < 400
    except Exception:
        return False


def _build_prompt(venue_name: str) -> str:
    return f"""\
For the academic venue "{venue_name}", provide two URLs:
1. venue_url — the official conference or journal homepage
2. template_url — the Overleaf gallery LaTeX template link (overleaf.com/latex/templates/...) \
if one exists, otherwise null

Respond with ONLY a valid JSON object, no prose, no markdown fences:
{{"venue_url": "<URL or null>", "template_url": "<URL or null>"}}
"""
