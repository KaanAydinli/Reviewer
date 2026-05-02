from __future__ import annotations

import logging

from ..llm_client import LLMClient, make_llm_client
from .constants import RECOMMENDER_MAX_ATTEMPTS

logger = logging.getLogger(__name__)

_MAX_OUTPUT_TOKENS = 128


class TemplateUrlRecommender:
    """
    For an external venue (not in our DB) attempts to find the URL of its
    official LaTeX template — Overleaf gallery, conference website, etc.
    Returns None when the LLM is not confident enough to produce a URL.
    """

    def __init__(self, client: LLMClient | None = None) -> None:
        self._client = client or make_llm_client()

    def suggest_url(self, venue_name: str) -> str | None:
        prompt = _build_prompt(venue_name)
        last_error: Exception | None = None

        for _ in range(RECOMMENDER_MAX_ATTEMPTS):
            try:
                raw = self._client.complete(prompt, max_tokens=_MAX_OUTPUT_TOKENS).strip()
                if raw.lower() in {"null", "none", "unknown", ""}:
                    return None
                if raw.startswith("http://") or raw.startswith("https://"):
                    return raw
                raise ValueError(f"Response is not a URL or null: {raw!r}")
            except Exception as exc:
                last_error = exc

        logger.warning("TemplateUrlRecommender failed for %r: %s", venue_name, last_error)
        return None


def _build_prompt(venue_name: str) -> str:
    return f"""\
What is the most likely URL for the official LaTeX submission template for the academic \
venue "{venue_name}"? This could be an Overleaf gallery link, the conference or journal \
website template page, or a direct zip/download link.

Reply with ONLY the URL if you are confident it exists and is publicly accessible, \
or the word "null" if you are not sure.
Do not add any explanation, punctuation, or markdown.
"""
