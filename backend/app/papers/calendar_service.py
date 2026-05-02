"""Calendar service — derives events dynamically from live Supabase data.

Derived event IDs (no extra storage needed):
  paper_deadline_{paper_id}
  review_deadline_{paper_reviewer_row_id}

Custom events (conference, meeting, workshop, other, custom) are stored
in the lab_calendar_events table.
"""
from __future__ import annotations

from typing import Any

from fastapi import HTTPException

from app.db.db import supabase
from app.db.paper_repository import (
    LABS,
    PAPER_AUTHORS,
    PAPER_REVIEWERS,
    PAPER_REVIEWS_META,
    PAPERS,
    _exec,
)

LAB_CALENDAR_EVENTS = "lab_calendar_events"


def _ds(value: Any) -> str | None:
    return str(value)[:10] if value else None


def _fmt(ev: dict) -> dict:
    return {
        "id": ev["id"],
        "title": ev["title"],
        "date": _ds(ev.get("date")),
        "type": ev.get("type", "custom"),
        "color": ev.get("color") or "#64748b",
        "paper_id": ev.get("paper_id"),
        "reviewer_id": str(ev["reviewer_id"]) if ev.get("reviewer_id") else None,
        "description": ev.get("description"),
        "range_start": _ds(ev.get("range_start")),
    }


# ---------------------------------------------------------------------------
# GET
# ---------------------------------------------------------------------------

def get_calendar_events(
    lab_id: str,
    user_id: str | None = None,
    role: str = "host",
) -> list[dict]:
    events: list[dict] = []

    papers_rows = (_exec(
        lambda: supabase.table(PAPERS).select("id,title,round,created_at").eq("lab_id", lab_id)
    ).data or [])
    papers = {p["id"]: p for p in papers_rows}

    # Attendee: build the set of paper_ids they can see
    allowed: set[str] | None = None
    if role == "attendee" and user_id:
        allowed = set()
        for row in (_exec(
            lambda: supabase.table(PAPER_AUTHORS).select("paper_id").eq("user_id", user_id)
        ).data or []):
            if row["paper_id"] in papers:
                allowed.add(row["paper_id"])
        for row in (_exec(
            lambda: supabase.table(PAPER_REVIEWERS).select("paper_id").eq("user_id", user_id)
        ).data or []):
            if row["paper_id"] in papers:
                allowed.add(row["paper_id"])

    if papers:
        paper_ids = list(papers.keys())

        # --- paper_deadline (submission) and review deadline events ---
        for meta in (_exec(
            lambda: supabase.table(PAPER_REVIEWS_META)
            .select("paper_id,paper_deadline,global_deadline")
            .in_("paper_id", paper_ids)
        ).data or []):
            pid = meta["paper_id"]
            if allowed is not None and pid not in allowed:
                continue
            paper = papers.get(pid, {})
            # Submission deadline (paper_deadline)
            if meta.get("paper_deadline"):
                events.append(_fmt({
                    "id": f"paper_deadline_{pid}",
                    "title": f"Submit: {paper.get('title') or 'Paper'}",
                    "date": meta["paper_deadline"],
                    "type": "paper_deadline",
                    "color": "#ef4444",
                    "paper_id": pid,
                    "description": f"Conference submission deadline for '{paper.get('title') or 'this paper'}'.",
                    "range_start": _ds(paper.get("created_at")),
                }))
            # Review deadline (global_deadline) — shown as a separate event
            elif meta.get("global_deadline"):
                events.append(_fmt({
                    "id": f"paper_deadline_{pid}",
                    "title": f"Review due: {paper.get('title') or 'Paper'}",
                    "date": meta["global_deadline"],
                    "type": "paper_deadline",
                    "color": "#f97316",
                    "paper_id": pid,
                    "description": f"Review deadline for '{paper.get('title') or 'this paper'}'.",
                    "range_start": _ds(paper.get("created_at")),
                }))

        # --- review_deadline events ---
        active_statuses = ("PENDING", "RESCHEDULED")
        for rev in (_exec(
            lambda: supabase.table(PAPER_REVIEWERS)
            .select("id,paper_id,user_id,deadline,status,round,assigned_at,users(display_name,email)")
            .in_("paper_id", paper_ids)
        ).data or []):
            if not rev.get("deadline"):
                continue
            pid = rev["paper_id"]
            paper = papers.get(pid, {})
            if int(rev.get("round") or 1) != int(paper.get("round") or 1):
                continue
            if rev.get("status") not in active_statuses:
                continue
            if allowed is not None and pid not in allowed:
                continue
            if role == "attendee" and user_id and rev["user_id"] != user_id:
                continue
            u = rev.get("users") or {}
            rname = u.get("display_name") or (u.get("email") or "").split("@")[0] or "Reviewer"
            events.append(_fmt({
                "id": f"review_deadline_{rev['id']}",
                "title": f"Review: {paper.get('title') or 'Paper'}",
                "date": rev["deadline"],
                "type": "review_deadline",
                "color": "#f97316",
                "paper_id": pid,
                "reviewer_id": rev["user_id"],
                "description": f"{rname} must complete review by this date.",
                "range_start": _ds(rev.get("assigned_at")),
            }))

    # --- custom events ---
    for ev in (_exec(
        lambda: supabase.table(LAB_CALENDAR_EVENTS).select("*").eq("lab_id", lab_id)
    ).data or []):
        if allowed is not None and ev.get("paper_id") and ev["paper_id"] not in allowed:
            continue
        events.append(_fmt(ev))

    return events


# ---------------------------------------------------------------------------
# CREATE (custom events only)
# ---------------------------------------------------------------------------

def create_calendar_event(
    lab_id: str,
    user_id: str,
    title: str,
    date: str,
    type_: str,
    color: str,
    paper_id: str | None = None,
    reviewer_id: str | None = None,
    description: str | None = None,
    range_start: str | None = None,
) -> dict:
    row: dict[str, Any] = {
        "lab_id": lab_id,
        "created_by": user_id,
        "title": title,
        "date": date,
        "type": type_,
        "color": color,
    }
    if paper_id:
        row["paper_id"] = paper_id
    if reviewer_id:
        row["reviewer_id"] = reviewer_id
    if description:
        row["description"] = description
    if range_start:
        row["range_start"] = range_start

    res = _exec(lambda: supabase.table(LAB_CALENDAR_EVENTS).insert(row).select("*"))
    ev = res.data[0]
    return _fmt(ev)


# ---------------------------------------------------------------------------
# UPDATE DATE
# ---------------------------------------------------------------------------

def update_calendar_event_date(event_id: str, new_date: str) -> dict:
    if event_id.startswith("paper_deadline_"):
        pid = event_id[len("paper_deadline_"):]
        _exec(lambda: supabase.table(PAPER_REVIEWS_META)
              .update({"global_deadline": new_date}).eq("paper_id", pid))
        rows = (_exec(
            lambda: supabase.table(PAPERS).select("title,created_at").eq("id", pid)
        ).data or [])
        title = rows[0].get("title") if rows else "Paper"
        created_at = rows[0].get("created_at") if rows else None
        return _fmt({
            "id": event_id, "title": f"Deadline: {title}", "date": new_date,
            "type": "paper_deadline", "color": "#ef4444", "paper_id": pid,
            "range_start": _ds(created_at),
        })

    if event_id.startswith("review_deadline_"):
        rev_id = event_id[len("review_deadline_"):]
        _exec(lambda: supabase.table(PAPER_REVIEWERS)
              .update({"deadline": new_date}).eq("id", rev_id))
        rows = (_exec(
            lambda: supabase.table(PAPER_REVIEWERS)
            .select("paper_id,user_id,assigned_at,users(display_name)")
            .eq("id", rev_id)
        ).data or [])
        rev = rows[0] if rows else {}
        pid = rev.get("paper_id")
        p_rows = (_exec(lambda: supabase.table(PAPERS).select("title").eq("id", pid)).data or []) if pid else []
        title = p_rows[0].get("title") if p_rows else "Paper"
        return _fmt({
            "id": event_id, "title": f"Review: {title}", "date": new_date,
            "type": "review_deadline", "color": "#f97316",
            "paper_id": pid, "reviewer_id": rev.get("user_id"),
            "range_start": _ds(rev.get("assigned_at")),
        })

    # Custom event
    rows = (_exec(
        lambda: supabase.table(LAB_CALENDAR_EVENTS)
        .update({"date": new_date}).eq("id", event_id).select("*")
    ).data or [])
    if not rows:
        raise HTTPException(404, "Calendar event not found")
    return _fmt(rows[0])


# ---------------------------------------------------------------------------
# DELETE
# ---------------------------------------------------------------------------

def delete_calendar_event(event_id: str) -> None:
    if event_id.startswith("paper_deadline_"):
        pid = event_id[len("paper_deadline_"):]
        _exec(lambda: supabase.table(PAPER_REVIEWS_META)
              .update({"global_deadline": None}).eq("paper_id", pid))
        return

    if event_id.startswith("review_deadline_"):
        rev_id = event_id[len("review_deadline_"):]
        _exec(lambda: supabase.table(PAPER_REVIEWERS)
              .update({"deadline": None}).eq("id", rev_id))
        return

    _exec(lambda: supabase.table(LAB_CALENDAR_EVENTS).delete().eq("id", event_id))
