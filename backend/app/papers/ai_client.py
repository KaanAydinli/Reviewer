"""Async client for the TypeScript AI service.

Wraps ``POST /api/review/run`` — the existing endpoint that runs
the Playwright-driven AI review on an Overleaf project. We do
*not* modify any AI logic; this client only invokes it.
"""
from __future__ import annotations

import os

import httpx


class AIServiceError(Exception):
    pass


def _ai_base_url() -> str:
    return os.getenv("PLAYWRIGHT_BASE_URL", "http://localhost:2500")


def _handshake_header_and_secret() -> tuple[str, str | None]:
    header = os.getenv("PLAYWRIGHT_HANDSHAKE_HEADER", "X-Playwright-Handshake")
    secret = os.getenv("PLAYWRIGHT_HANDSHAKE_SECRET")
    return header, secret


async def run_ai_review(overleaf_url: str, *, timeout: float = 600.0) -> dict[str, object]:
    """Trigger the AI reviewer for the given Overleaf URL.

    The AI service serializes review runs internally (returns 409 if
    one is already in progress); callers should treat 409 as transient
    and retry after a delay.
    """
    header, secret = _handshake_header_and_secret()
    if not secret:
        raise AIServiceError("PLAYWRIGHT_HANDSHAKE_SECRET is not configured")

    target = f"{_ai_base_url()}/api/review/run"

    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            response = await client.post(
                target,
                headers={header: secret, "Content-Type": "application/json"},
                json={"projectNameOrLink": overleaf_url},
            )
    except httpx.RequestError as exc:
        raise AIServiceError(f"AI service unreachable: {exc}") from exc

    if response.status_code == 409:
        raise AIServiceError("AI service is busy; another review is in progress")

    if response.status_code >= 400:
        try:
            body = response.json()
        except ValueError:
            body = response.text
        raise AIServiceError(f"AI review failed ({response.status_code}): {body}")

    try:
        return response.json()
    except ValueError as exc:
        raise AIServiceError(f"AI review returned non-JSON: {exc}") from exc
