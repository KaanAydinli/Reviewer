from app.db.db import supabase
import uuid


PAPER_STATE_TABLE = "paper_service_papers"
CALENDAR_STATE_TABLE = "paper_service_calendar_events"


def _row_uuid(table_name: str, business_id: str) -> str:
    # Stable UUID for upsert/delete while payload keeps original business IDs.
    return str(uuid.uuid5(uuid.NAMESPACE_URL, f"{table_name}:{business_id}"))


def list_papers() -> list[dict] | None:
    """Return paper payloads from Supabase. None means DB/table unavailable."""
    try:
        response = supabase.table(PAPER_STATE_TABLE).select("id,payload").execute()
        rows = response.data or []
        papers: list[dict] = []
        for row in rows:
            payload = row.get("payload") or {}
            if not isinstance(payload, dict):
                continue
            if payload.get("id"):
                papers.append(payload)
        return papers
    except Exception:
        return None


def list_paper_ids() -> list[str] | None:
    papers = list_papers()
    if papers is None:
        return None
    return [paper.get("id") for paper in papers if paper.get("id")]


def upsert_paper(paper: dict) -> bool:
    paper_id = paper.get("id")
    if not paper_id:
        return False
    try:
        supabase.table(PAPER_STATE_TABLE).upsert(
            {"id": _row_uuid(PAPER_STATE_TABLE, paper_id), "payload": paper},
            on_conflict="id",
        ).execute()
        return True
    except Exception:
        return False


def delete_paper(paper_id: str) -> bool:
    try:
        supabase.table(PAPER_STATE_TABLE).delete().eq("id", _row_uuid(PAPER_STATE_TABLE, paper_id)).execute()
        return True
    except Exception:
        return False


def replace_all_papers(papers: list[dict]) -> bool:
    existing_ids = list_paper_ids()
    if existing_ids is None:
        return False

    keep_ids = {paper.get("id") for paper in papers if paper.get("id")}

    for paper in papers:
        if not upsert_paper(paper):
            return False

    stale_ids = [paper_id for paper_id in existing_ids if paper_id not in keep_ids]
    for paper_id in stale_ids:
        if not delete_paper(paper_id):
            return False

    return True


def list_calendar_events() -> list[dict] | None:
    """Return calendar event payloads from Supabase. None means DB/table unavailable."""
    try:
        response = supabase.table(CALENDAR_STATE_TABLE).select("id,payload").execute()
        rows = response.data or []
        events: list[dict] = []
        for row in rows:
            payload = row.get("payload") or {}
            if not isinstance(payload, dict):
                continue
            if payload.get("id"):
                events.append(payload)
        return events
    except Exception:
        return None


def list_calendar_event_ids() -> list[str] | None:
    events = list_calendar_events()
    if events is None:
        return None
    return [event.get("id") for event in events if event.get("id")]


def upsert_calendar_event(event: dict) -> bool:
    event_id = event.get("id")
    if not event_id:
        return False
    try:
        supabase.table(CALENDAR_STATE_TABLE).upsert(
            {"id": _row_uuid(CALENDAR_STATE_TABLE, event_id), "payload": event},
            on_conflict="id",
        ).execute()
        return True
    except Exception:
        return False


def delete_calendar_event(event_id: str) -> bool:
    try:
        supabase.table(CALENDAR_STATE_TABLE).delete().eq("id", _row_uuid(CALENDAR_STATE_TABLE, event_id)).execute()
        return True
    except Exception:
        return False


def replace_all_calendar_events(events: list[dict]) -> bool:
    existing_ids = list_calendar_event_ids()
    if existing_ids is None:
        return False

    keep_ids = {event.get("id") for event in events if event.get("id")}

    for event in events:
        if not upsert_calendar_event(event):
            return False

    stale_ids = [event_id for event_id in existing_ids if event_id not in keep_ids]
    for event_id in stale_ids:
        if not delete_calendar_event(event_id):
            return False

    return True


def get_reviewer_info(user_id: str) -> dict | None:
    try:
        response = supabase.table("users").select("display_name,email").eq("id", user_id).execute()
        if response.data:
            row = response.data[0]
            display_name = row.get("display_name") or row.get("email") or "Unknown"
            
            # Derive initials from display_name or email for the avatar
            initials = "".join([n[0] for n in display_name.split() if n])[:2].upper()
            if not initials:
                initials = display_name[0].upper() if display_name else "U"

            return {
                "id": user_id,
                "name": display_name,
                "avatar": initials,
                "email": row.get("email") or ""
            }
    except Exception:
        pass
    return None




def lookup_user_id(name_or_email: str) -> str | None:
    """Resolve a display name or email to a user UUID, checking users table first."""
    try:
        resp = supabase.table("users").select("id").eq("display_name", name_or_email).execute()
        if resp.data:
            return resp.data[0]["id"]
    except Exception:
        pass
    try:
        resp = supabase.table("users").select("id").eq("email", name_or_email).execute()
        if resp.data:
            return resp.data[0]["id"]
    except Exception:
        pass
    return None


def lookup_user_id_by_membership_name(display_name: str) -> str | None:
    """Resolve a membership display name to a user UUID via the memberships table."""
    try:
        resp = supabase.table("lab_management_memberships").select("user_id").eq("display_name", display_name).execute()
        if resp.data:
            return resp.data[0]["user_id"]
    except Exception:
        pass
    return None
