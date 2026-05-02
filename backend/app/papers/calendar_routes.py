from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel

from app.auth.auth_model import User
from app.auth.dependencies import get_current_user
from app.db.db import supabase
from app.papers import calendar_service
from app.db.paper_repository import LABS, PAPERS, _exec

LAB_CALENDAR_EVENTS = "lab_calendar_events"

router = APIRouter(prefix="/calendar", tags=["calendar"])


class CreateEventBody(BaseModel):
    lab_id: str
    title: str
    date: str
    type: str = "custom"
    color: str = "#64748b"
    paper_id: str | None = None
    reviewer_id: str | None = None
    description: str | None = None
    range_start: str | None = None


class UpdateDateBody(BaseModel):
    date: str


def _is_host(lab_id: str, user_id: str) -> bool:
    rows = (_exec(
        lambda: supabase.table(LABS).select("host_id").eq("id", lab_id)
    ).data or [])
    return bool(rows and rows[0]["host_id"] == user_id)


def _authorize_event(event_id: str, uid: str) -> None:
    """Raise 403 if uid is not allowed to mutate this event."""
    if event_id.startswith("review_deadline_"):
        raise HTTPException(403, "Review deadlines can only be changed from the paper panel.")

    if event_id.startswith("paper_deadline_"):
        pid = event_id[len("paper_deadline_"):]
        rows = (_exec(lambda: supabase.table(PAPERS).select("lab_id").eq("id", pid)).data or [])
        if not rows or not _is_host(rows[0]["lab_id"], uid):
            raise HTTPException(403, "Only the lab host can modify paper deadlines.")
        return

    # Custom events are personal calendar entries.
    try:
        rows = (_exec(
            lambda: supabase.table(LAB_CALENDAR_EVENTS)
            .select("lab_id,created_by").eq("id", event_id)
        ).data or [])
    except Exception:
        rows = []
    if not rows:
        raise HTTPException(404, "Event not found.")
    ev = rows[0]
    if str(ev["created_by"]) != uid:
        raise HTTPException(403, "Not authorized to modify this event.")


@router.get("")
def get_calendar(
    lab_id: str = Query(...),
    reviewer_id: str | None = Query(None),
    user_name: str | None = Query(None),
    current_user: User = Depends(get_current_user),
):
    uid = str(current_user.id)
    role = "host" if _is_host(lab_id, uid) else "attendee"
    return calendar_service.get_calendar_events(
        lab_id=lab_id,
        user_id=uid,
        role=role,
    )


@router.post("", status_code=201)
def create_event(
    body: CreateEventBody,
    current_user: User = Depends(get_current_user),
):
    return calendar_service.create_calendar_event(
        lab_id=body.lab_id,
        user_id=str(current_user.id),
        title=body.title,
        date=body.date,
        type_=body.type,
        color=body.color,
        paper_id=body.paper_id,
        reviewer_id=body.reviewer_id,
        description=body.description,
        range_start=body.range_start,
    )


@router.patch("/{event_id}")
def update_event_date(
    event_id: str,
    body: UpdateDateBody,
    current_user: User = Depends(get_current_user),
):
    _authorize_event(event_id, str(current_user.id))
    return calendar_service.update_calendar_event_date(event_id, body.date)


@router.delete("/{event_id}")
def delete_event(
    event_id: str,
    current_user: User = Depends(get_current_user),
):
    _authorize_event(event_id, str(current_user.id))
    calendar_service.delete_calendar_event(event_id)
    return {"status": "deleted"}
