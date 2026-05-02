from __future__ import annotations

from .constants import VALID_PAPER_TYPES


def validate_tag_output(parsed: dict, valid_slugs: list[str]) -> tuple[str, str]:
    """
    Validates the LLM JSON output for a tag recommendation.

    Returns (tag_slug, reason) on success.
    Raises ValueError with a descriptive message on failure.
    """
    if not isinstance(parsed, dict):
        raise ValueError(f"Expected a JSON object, got {type(parsed).__name__}")

    slug = parsed.get("tag_slug")
    if not isinstance(slug, str) or not slug.strip():
        raise ValueError("Missing or empty 'tag_slug' in response")
    slug = slug.strip()
    if slug not in valid_slugs:
        raise ValueError(f"Unknown tag slug {slug!r}; valid: {valid_slugs}")

    reason = parsed.get("reason")
    if not isinstance(reason, str) or len(reason.strip()) < 5:
        raise ValueError("Missing or too-short 'reason' in response")

    return slug, reason.strip()


def validate_type_output(parsed: dict) -> tuple[str, str]:
    """
    Validates the LLM JSON output for a type recommendation.

    Returns (paper_type, reason) on success.
    Raises ValueError with a descriptive message on failure.
    """
    if not isinstance(parsed, dict):
        raise ValueError(f"Expected a JSON object, got {type(parsed).__name__}")

    paper_type = parsed.get("paper_type")
    if not isinstance(paper_type, str) or not paper_type.strip():
        raise ValueError("Missing or empty 'paper_type' in response")
    paper_type = paper_type.strip().upper()
    if paper_type not in VALID_PAPER_TYPES:
        raise ValueError(f"Unknown paper_type {paper_type!r}; valid: {VALID_PAPER_TYPES}")

    reason = parsed.get("reason")
    if not isinstance(reason, str) or len(reason.strip()) < 5:
        raise ValueError("Missing or too-short 'reason' in response")

    return paper_type, reason.strip()
