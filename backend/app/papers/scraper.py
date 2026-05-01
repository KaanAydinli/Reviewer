"""Overleaf metadata scraper — proxies to the TS AI service.

The AI service exposes ``POST /api/scrape/overleaf`` (added in
``ai/src/server.ts``). This module wraps that call in an httpx
client, applying the same handshake header used by the existing
playwright proxy in ``app.overleafai.ai_service``.
"""
from __future__ import annotations

import os

import httpx

from .models import ScrapeError


def _ai_base_url() -> str:
    return os.getenv("PLAYWRIGHT_BASE_URL", "http://localhost:2500")


def _handshake_header_and_secret() -> tuple[str, str | None]:
    header = os.getenv("PLAYWRIGHT_HANDSHAKE_HEADER", "X-Playwright-Handshake")
    secret = os.getenv("PLAYWRIGHT_HANDSHAKE_SECRET")
    return header, secret


async def scrape_overleaf(overleaf_url: str, *, timeout: float = 90.0) -> dict[str, object]:
    """Call the AI service and return ``{title, authors}``.

    Falls back to ``ScrapeError`` on any failure — the caller decides
    whether to swallow it (paper still gets created with placeholder
    title) or surface it.
    """
    header, secret = _handshake_header_and_secret()
    if not secret:
        raise ScrapeError("PLAYWRIGHT_HANDSHAKE_SECRET is not configured")

    target = f"{_ai_base_url()}/api/scrape/overleaf"

    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            response = await client.post(
                target,
                headers={header: secret, "Content-Type": "application/json"},
                json={"projectNameOrLink": overleaf_url},
            )
    except httpx.RequestError as exc:
        raise ScrapeError(f"AI service unreachable: {exc}") from exc

    if response.status_code >= 400:
        try:
            body = response.json()
        except ValueError:
            body = response.text
        raise ScrapeError(f"AI scrape failed ({response.status_code}): {body}")

    try:
        data = response.json()
    except ValueError as exc:
        raise ScrapeError(f"AI scrape returned non-JSON: {exc}") from exc

    title = (data.get("title") or "").strip()
    authors_raw = data.get("authors") or []
    authors = [str(a).strip() for a in authors_raw if str(a).strip()]
    return {"title": title, "authors": authors}
