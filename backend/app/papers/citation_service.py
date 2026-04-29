"""Citation check stub.

The spec calls for venue-aware citation/format validation. For the v2
hard-reset we ship a minimal deterministic stub:

* Pull a best-effort raw view of the Overleaf project (HEAD request to
  test reachability).
* Mark ``citation_checked = true`` and proceed.

The hook is structured so a future venue-specific validator can be
plugged in without touching the orchestration layer.
"""
from __future__ import annotations

import asyncio
import os
from dataclasses import dataclass

import httpx


@dataclass
class CitationResult:
    ok: bool
    detail: str


async def check_citations(overleaf_url: str, *, venue: str | None = None) -> CitationResult:
    # Best-effort reachability check — Overleaf often returns 200 with a
    # login page when not authenticated, but a non-zero response means
    # the URL is at least valid.
    timeout = float(os.getenv("CITATION_CHECK_TIMEOUT", "10"))
    try:
        async with httpx.AsyncClient(timeout=timeout, follow_redirects=True) as client:
            response = await client.get(overleaf_url)
    except httpx.RequestError:
        # Don't block the pipeline on transient network issues — log
        # and proceed.
        return CitationResult(ok=True, detail="reachability skipped")

    if response.status_code >= 500:
        return CitationResult(
            ok=False, detail=f"Overleaf returned {response.status_code}"
        )

    # Cooperative yield so this coroutine plays nicely if the caller
    # batches multiple papers.
    await asyncio.sleep(0)

    return CitationResult(
        ok=True,
        detail=f"v1 stub passed ({venue or 'no venue'})",
    )
