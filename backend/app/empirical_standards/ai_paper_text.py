"""Synchronous client for the AI service's /api/scrape/paper-text endpoint.

Uses the same Playwright-driven readPaper tool the reviewer uses, so the
checklist context matches what the AI reviewer actually sees on Overleaf.
"""
from __future__ import annotations

import logging
import os

import httpx

log = logging.getLogger(__name__)


def _ai_base_url() -> str:
    return os.getenv("PLAYWRIGHT_BASE_URL", "http://localhost:2500")


def _handshake_header_and_secret() -> tuple[str, str | None]:
    header = os.getenv("PLAYWRIGHT_HANDSHAKE_HEADER", "X-Playwright-Handshake")
    secret = os.getenv("PLAYWRIGHT_HANDSHAKE_SECRET")
    return header, secret


def fetch_paper_text(overleaf_url: str, *, timeout: float = 180.0) -> str | None:
    """Return the numbered paper text from Overleaf, or None on failure."""
    if not overleaf_url:
        return None

    header, secret = _handshake_header_and_secret()
    if not secret:
        log.warning("PLAYWRIGHT_HANDSHAKE_SECRET not set; skipping paper-text fetch")
        return None

    target = f"{_ai_base_url()}/api/scrape/paper-text"
    try:
        response = httpx.post(
            target,
            headers={header: secret, "Content-Type": "application/json"},
            json={"projectNameOrLink": overleaf_url},
            timeout=timeout,
        )
    except httpx.RequestError as exc:
        log.warning("paper-text fetch failed: %s", exc)
        return None

    if response.status_code >= 400:
        log.warning("paper-text fetch returned %s: %s", response.status_code, response.text[:200])
        return None

    try:
        data = response.json()
    except ValueError as exc:
        log.warning("paper-text returned non-JSON: %s", exc)
        return None

    text = data.get("paperText")
    if isinstance(text, str) and text.strip():
        return text
    return None
