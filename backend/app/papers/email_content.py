from __future__ import annotations

from typing import Iterable

from app.config import get_settings


def frontend_url(path: str) -> str:
    base = get_settings().FRONTEND_BASE_URL.rstrip("/")
    if not path.startswith("/"):
        path = f"/{path}"
    return f"{base}{path}"


def paper_dashboard_url(paper_id: str) -> str:
    return frontend_url(f"/dashboard/papers/{paper_id}")


def papers_dashboard_url() -> str:
    return frontend_url("/dashboard/papers")


def reviewer_dashboard_url() -> str:
    return frontend_url("/dashboard/lab/attendee")


def format_paper_type(value: str | None) -> str | None:
    if not value:
        return None
    normalized = value.strip().replace("_", " ").replace("-", " ")
    return " ".join(part.capitalize() for part in normalized.split())


def format_tag(value: str | None) -> str | None:
    if not value:
        return None
    normalized = value.strip().replace("_", " ").replace("-", " ")
    if normalized.islower():
        return normalized.title()
    return normalized


def paper_detail_lines(
    *,
    title: str,
    host_name: str | None = None,
    venue: str | None = None,
    tag: str | None = None,
    paper_type: str | None = None,
    round_: int | None = None,
    review_deadline: str | None = None,
    response_deadline: str | None = None,
    paper_deadline: str | None = None,
    overleaf_url: str | None = None,
    dashboard_url: str | None = None,
) -> list[str]:
    lines = [f"Paper: {title}"]
    if host_name:
        lines.append(f"Hosted by: {host_name}")
    if venue:
        lines.append(f"Venue: {venue}")
    formatted_tag = format_tag(tag)
    if formatted_tag:
        lines.append(f"Track: {formatted_tag}")
    formatted_paper_type = format_paper_type(paper_type)
    if formatted_paper_type:
        lines.append(f"Paper type: {formatted_paper_type}")
    if round_ is not None:
        lines.append(f"Round: {round_}")
    if review_deadline:
        lines.append(f"Review deadline: {review_deadline}")
    if response_deadline:
        lines.append(f"Response deadline: {response_deadline}")
    if paper_deadline:
        lines.append(f"Paper deadline: {paper_deadline}")
    if overleaf_url:
        lines.append(f"Overleaf: {overleaf_url}")
    if dashboard_url:
        lines.append(f"Dashboard: {dashboard_url}")
    return lines


def build_message(
    headline: str,
    detail_lines: Iterable[str] | None = None,
    *,
    extra_blocks: Iterable[str] | None = None,
) -> str:
    blocks = [headline]
    if detail_lines:
        lines = [line for line in detail_lines if line]
        if lines:
            blocks.append("\n".join(lines))
    if extra_blocks:
        blocks.extend(block for block in extra_blocks if block)
    return "\n\n".join(blocks)
