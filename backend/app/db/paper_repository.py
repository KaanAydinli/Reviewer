import re
import sys
import uuid
from datetime import date, datetime

from app.db.db import supabase


def _log_repo_error(label: str, exc: BaseException) -> None:
    """Surface repository errors instead of silently dropping them.

    Persistence failures used to be swallowed by bare `except` blocks, which
    made bugs like "Complete Review didn't save" invisible. We still don't
    want a single failed write to crash the API, so we log and continue.
    """
    print(f"[paper_repository] {label}: {exc!r}", file=sys.stderr, flush=True)


# Normalized tables (current source of truth).
PAPER_RECORDS_TABLE = "paper_service_paper_records"
PAPER_AUTHORS_TABLE = "paper_service_paper_authors"
PAPER_REVIEWERS_TABLE = "paper_service_paper_reviewers"
PAPER_REVIEWER_REQUESTS_TABLE = "paper_service_paper_reviewer_requests"
PAPER_AUTHOR_SUBMISSION_TABLE = "paper_service_paper_author_submission_requests"
PAPER_PAST_ROUNDS_TABLE = "paper_service_paper_past_rounds"
CALENDAR_RECORDS_TABLE = "paper_service_calendar_event_records"

# Legacy jsonb-payload tables. Kept for one-time migration on first load.
LEGACY_PAPERS_TABLE = "paper_service_papers"
LEGACY_CALENDAR_TABLE = "paper_service_calendar_events"


_UUID_RE = re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$",
    re.I,
)


def _is_uuid_str(value) -> bool:
    return isinstance(value, str) and bool(_UUID_RE.match(value))


def _coerce_scalar(value):
    """JSON-safe coercion for values that flow into Supabase upserts.

    Supabase serializes via stdlib json which cannot encode datetime/date,
    so callers that drop a datetime into the paper dict (e.g. submission
    request timestamps) used to silently break the persist.
    """
    if isinstance(value, datetime):
        return value.isoformat()
    if isinstance(value, date):
        return value.isoformat()
    return value


def _legacy_row_uuid(table_name: str, business_id: str) -> str:
    return str(uuid.uuid5(uuid.NAMESPACE_URL, f"{table_name}:{business_id}"))


# --------------------------------------------------------------------------
# Paper dict <-> normalized rows
# --------------------------------------------------------------------------


def _split_paper_dict(paper: dict) -> dict:
    """Split an in-memory paper dict into rows for the normalized tables."""
    pid = paper["id"]
    record = {
        "id": pid,
        "lab_id": paper.get("lab_id"),
        "title": paper.get("title") or "",
        "status": paper.get("status") or "draft",
        "overleaf_url": paper.get("overleaf_url"),
        "overleaf_invite_url": paper.get("overleaf_invite_url"),
        "abstract": paper.get("abstract"),
        "deadline_date": _coerce_scalar(paper.get("deadline_date")),
        "response_deadline": _coerce_scalar(paper.get("response_deadline")),
        "response_deadline_set_at": _coerce_scalar(paper.get("response_deadline_set_at")),
        "review_started_at": _coerce_scalar(paper.get("review_started_at")),
        "round": int(paper.get("round") or 1),
        "ai_review_done": bool(paper.get("ai_review_done", False)),
        "reference_check_done": bool(paper.get("reference_check_done", False)),
        "format_check_done": bool(paper.get("format_check_done", False)),
        "reviewer_review_done": bool(paper.get("reviewer_review_done", False)),
        "main_paper_id": paper.get("main_paper_id"),
        "venue_id": paper.get("venue_id"),
    }

    author_ids = paper.get("author_ids") or []
    author_names = paper.get("authors") or []
    author_rows: list[dict] = []
    n = max(len(author_ids), len(author_names))
    for i in range(n):
        uid = author_ids[i] if i < len(author_ids) else None
        name = author_names[i] if i < len(author_names) else None
        if not uid and not name:
            continue
        author_rows.append({
            "paper_id": pid,
            "position": i,
            "user_id": uid or None,
            "display_name": name or None,
        })

    assignments = paper.get("reviewer_assignments") or {}
    deadlines = paper.get("reviewer_deadlines") or {}
    completions = paper.get("reviewer_completions") or {}
    round_no = int(paper.get("round") or 1)

    reviewer_rows: list[dict] = []
    seen_reviewers: set[str] = set()

    def _add_reviewer(rid: str, status: str) -> None:
        if not rid or rid in seen_reviewers:
            return
        seen_reviewers.add(rid)
        reviewer_rows.append({
            "paper_id": pid,
            "reviewer_id": rid,
            "status": status,
            "assigned_at": _coerce_scalar(assignments.get(rid)),
            "deadline_date": _coerce_scalar(deadlines.get(rid)),
            "completed": bool(completions.get(rid, False)),
            "round": round_no,
        })

    for rid in paper.get("reviewer_ids") or []:
        _add_reviewer(rid, "active")
    for rid in paper.get("declined_reviewer_ids") or []:
        _add_reviewer(rid, "declined")
    for rid in paper.get("past_round_reviewer_ids") or []:
        _add_reviewer(rid, "past_round")

    request_rows: list[dict] = []
    for rid, req in (paper.get("requests") or {}).items():
        if not rid or not isinstance(req, dict):
            continue
        request_rows.append({
            "paper_id": pid,
            "reviewer_id": rid,
            "type": req.get("type") or "",
            "reason": req.get("reason"),
            "requested_date": _coerce_scalar(req.get("requested_date")),
            "status": req.get("status") or "",
        })

    submission_row: dict | None = None
    raw_submission = paper.get("author_submission_request")
    if isinstance(raw_submission, dict):
        submission_row = {
            "paper_id": pid,
            "requested_by_user_id": raw_submission.get("requested_by_user_id"),
            "requested_by_name": raw_submission.get("requested_by_name"),
            "status": raw_submission.get("status") or "",
            "requested_at": _coerce_scalar(raw_submission.get("requested_at")),
            "resolved_at": _coerce_scalar(raw_submission.get("resolved_at")),
        }

    past_round_rows: list[dict] = []
    for past in paper.get("past_round_reviewers") or []:
        if not isinstance(past, dict):
            continue
        rnd = int(past.get("round") or 1)
        for rid in past.get("reviewer_ids") or []:
            if not rid:
                continue
            past_round_rows.append({
                "paper_id": pid,
                "round": rnd,
                "reviewer_id": rid,
            })

    return {
        "record": record,
        "authors": author_rows,
        "reviewers": reviewer_rows,
        "requests": request_rows,
        "submission": submission_row,
        "past_rounds": past_round_rows,
    }


def _build_paper_dict(
    record: dict,
    authors: list[dict],
    reviewers: list[dict],
    requests_rows: list[dict],
    submission: dict | None,
    past_rounds: list[dict],
) -> dict:
    paper: dict = {
        "id": record["id"],
        "lab_id": record.get("lab_id"),
        "title": record.get("title") or "",
        "status": record.get("status") or "draft",
        "overleaf_url": record.get("overleaf_url"),
        "overleaf_invite_url": record.get("overleaf_invite_url"),
        "abstract": record.get("abstract"),
        "deadline_date": record.get("deadline_date"),
        "response_deadline": record.get("response_deadline"),
        "response_deadline_set_at": record.get("response_deadline_set_at"),
        "review_started_at": record.get("review_started_at"),
        "round": int(record.get("round") or 1),
        "ai_review_done": bool(record.get("ai_review_done")),
        "reference_check_done": bool(record.get("reference_check_done")),
        "format_check_done": bool(record.get("format_check_done")),
        "reviewer_review_done": bool(record.get("reviewer_review_done")),
        "main_paper_id": record.get("main_paper_id"),
        "venue_id": record.get("venue_id"),
    }

    sorted_authors = sorted(authors, key=lambda a: a.get("position") or 0)
    paper["author_ids"] = [a["user_id"] for a in sorted_authors if a.get("user_id")]
    paper["authors"] = [
        (a.get("display_name") or a.get("user_id") or "")
        for a in sorted_authors
    ]

    paper["reviewer_ids"] = []
    paper["declined_reviewer_ids"] = []
    paper["past_round_reviewer_ids"] = []
    paper["reviewer_assignments"] = {}
    paper["reviewer_deadlines"] = {}
    paper["reviewer_completions"] = {}

    for r in reviewers:
        rid = r.get("reviewer_id")
        if not rid:
            continue
        st = r.get("status") or "active"
        if st == "active":
            paper["reviewer_ids"].append(rid)
        elif st == "declined":
            paper["declined_reviewer_ids"].append(rid)
        elif st == "past_round":
            paper["past_round_reviewer_ids"].append(rid)
        if r.get("assigned_at"):
            paper["reviewer_assignments"][rid] = r["assigned_at"]
        if r.get("deadline_date"):
            paper["reviewer_deadlines"][rid] = r["deadline_date"]
        if r.get("completed"):
            paper["reviewer_completions"][rid] = True

    if requests_rows:
        paper["requests"] = {}
        for req in requests_rows:
            rid = req.get("reviewer_id")
            if not rid:
                continue
            paper["requests"][rid] = {
                "type": req.get("type") or "",
                "reason": req.get("reason"),
                "requested_date": req.get("requested_date"),
                "status": req.get("status") or "",
            }

    if submission:
        paper["author_submission_request"] = {
            "requested_by_user_id": submission.get("requested_by_user_id"),
            "requested_by_name": submission.get("requested_by_name"),
            "status": submission.get("status"),
            "requested_at": submission.get("requested_at"),
            "resolved_at": submission.get("resolved_at"),
        }

    rounds_map: dict[int, list[str]] = {}
    for pr in past_rounds:
        rnd = int(pr.get("round") or 1)
        rid = pr.get("reviewer_id")
        if not rid:
            continue
        rounds_map.setdefault(rnd, []).append(rid)
    paper["past_round_reviewers"] = [
        {"round": rnd, "reviewer_ids": ids}
        for rnd, ids in sorted(rounds_map.items())
    ]

    return paper


def _group_by(rows: list[dict], key: str) -> dict[str, list[dict]]:
    grouped: dict[str, list[dict]] = {}
    for row in rows:
        k = row.get(key)
        if k is None:
            continue
        grouped.setdefault(k, []).append(row)
    return grouped


# --------------------------------------------------------------------------
# Paper CRUD
# --------------------------------------------------------------------------


def list_papers() -> list[dict] | None:
    """Return all papers reconstructed from the normalized tables.

    Returns None if the database is unreachable. Returns an empty list when no
    papers exist. On first run after the schema migration, attempts to migrate
    rows from the legacy jsonb-payload table.
    """
    try:
        records = supabase.table(PAPER_RECORDS_TABLE).select("*").execute().data or []
    except Exception:
        return None

    if not records:
        migrated = _migrate_legacy_papers()
        if migrated is None:
            return []
        return migrated

    try:
        authors = supabase.table(PAPER_AUTHORS_TABLE).select("*").execute().data or []
        reviewers = supabase.table(PAPER_REVIEWERS_TABLE).select("*").execute().data or []
        requests_rows = supabase.table(PAPER_REVIEWER_REQUESTS_TABLE).select("*").execute().data or []
        submissions = supabase.table(PAPER_AUTHOR_SUBMISSION_TABLE).select("*").execute().data or []
        past_rounds = supabase.table(PAPER_PAST_ROUNDS_TABLE).select("*").execute().data or []
    except Exception:
        return None

    authors_by = _group_by(authors, "paper_id")
    reviewers_by = _group_by(reviewers, "paper_id")
    requests_by = _group_by(requests_rows, "paper_id")
    submissions_by = {row["paper_id"]: row for row in submissions if row.get("paper_id")}
    past_rounds_by = _group_by(past_rounds, "paper_id")

    return [
        _build_paper_dict(
            rec,
            authors_by.get(rec["id"], []),
            reviewers_by.get(rec["id"], []),
            requests_by.get(rec["id"], []),
            submissions_by.get(rec["id"]),
            past_rounds_by.get(rec["id"], []),
        )
        for rec in records
    ]


def list_paper_ids() -> list[str] | None:
    try:
        records = supabase.table(PAPER_RECORDS_TABLE).select("id").execute().data or []
        return [r["id"] for r in records if r.get("id")]
    except Exception:
        return None


def upsert_paper(paper: dict) -> bool:
    paper_id = paper.get("id")
    if not paper_id:
        return False

    split = _split_paper_dict(paper)

    try:
        supabase.table(PAPER_RECORDS_TABLE).upsert(split["record"], on_conflict="id").execute()

        supabase.table(PAPER_AUTHORS_TABLE).delete().eq("paper_id", paper_id).execute()
        if split["authors"]:
            supabase.table(PAPER_AUTHORS_TABLE).insert(split["authors"]).execute()

        supabase.table(PAPER_REVIEWERS_TABLE).delete().eq("paper_id", paper_id).execute()
        if split["reviewers"]:
            supabase.table(PAPER_REVIEWERS_TABLE).insert(split["reviewers"]).execute()

        supabase.table(PAPER_REVIEWER_REQUESTS_TABLE).delete().eq("paper_id", paper_id).execute()
        if split["requests"]:
            supabase.table(PAPER_REVIEWER_REQUESTS_TABLE).insert(split["requests"]).execute()

        supabase.table(PAPER_AUTHOR_SUBMISSION_TABLE).delete().eq("paper_id", paper_id).execute()
        if split["submission"]:
            supabase.table(PAPER_AUTHOR_SUBMISSION_TABLE).insert(split["submission"]).execute()

        supabase.table(PAPER_PAST_ROUNDS_TABLE).delete().eq("paper_id", paper_id).execute()
        if split["past_rounds"]:
            supabase.table(PAPER_PAST_ROUNDS_TABLE).insert(split["past_rounds"]).execute()
        return True
    except Exception:
        return False


def delete_paper(paper_id: str) -> bool:
    try:
        supabase.table(PAPER_RECORDS_TABLE).delete().eq("id", paper_id).execute()
        return True
    except Exception:
        return False


def replace_all_papers(papers: list[dict]) -> bool:
    existing_ids = list_paper_ids()
    if existing_ids is None:
        return False

    keep_ids = {p.get("id") for p in papers if p.get("id")}

    for paper in papers:
        if not upsert_paper(paper):
            return False

    for stale in (pid for pid in existing_ids if pid not in keep_ids):
        if not delete_paper(stale):
            return False
    return True


# --------------------------------------------------------------------------
# Calendar event CRUD
# --------------------------------------------------------------------------


def _event_dict_to_row(event: dict) -> dict:
    return {
        "id": event["id"],
        "title": event.get("title") or "",
        "event_date": _coerce_scalar(event.get("date")),
        "type": event.get("type"),
        "color": event.get("color"),
        "paper_id": event.get("paper_id"),
        "reviewer_id": event.get("reviewer_id"),
        "description": event.get("description"),
        "range_start": _coerce_scalar(event.get("range_start")),
    }


def _event_row_to_dict(row: dict) -> dict:
    event = {
        "id": row["id"],
        "title": row.get("title") or "",
        "date": row.get("event_date"),
        "type": row.get("type"),
        "color": row.get("color"),
        "paper_id": row.get("paper_id"),
        "reviewer_id": row.get("reviewer_id"),
        "description": row.get("description") or "",
    }
    if row.get("range_start"):
        event["range_start"] = row["range_start"]
    return event


def list_calendar_events() -> list[dict] | None:
    try:
        rows = supabase.table(CALENDAR_RECORDS_TABLE).select("*").execute().data or []
    except Exception:
        return None

    if not rows:
        migrated = _migrate_legacy_calendar_events()
        if migrated is None:
            return []
        return migrated

    return [_event_row_to_dict(r) for r in rows]


def list_calendar_event_ids() -> list[str] | None:
    try:
        rows = supabase.table(CALENDAR_RECORDS_TABLE).select("id").execute().data or []
        return [r["id"] for r in rows if r.get("id")]
    except Exception:
        return None


def upsert_calendar_event(event: dict) -> bool:
    if not event.get("id"):
        return False
    try:
        supabase.table(CALENDAR_RECORDS_TABLE).upsert(
            _event_dict_to_row(event), on_conflict="id"
        ).execute()
        return True
    except Exception:
        return False


def delete_calendar_event(event_id: str) -> bool:
    try:
        supabase.table(CALENDAR_RECORDS_TABLE).delete().eq("id", event_id).execute()
        return True
    except Exception:
        return False


def replace_all_calendar_events(events: list[dict]) -> bool:
    existing_ids = list_calendar_event_ids()
    if existing_ids is None:
        return False

    keep_ids = {e.get("id") for e in events if e.get("id")}

    for event in events:
        if not upsert_calendar_event(event):
            return False

    for stale in (eid for eid in existing_ids if eid not in keep_ids):
        if not delete_calendar_event(stale):
            return False
    return True


# --------------------------------------------------------------------------
# Legacy jsonb-payload migration (runs on first load only)
# --------------------------------------------------------------------------


def _migrate_legacy_papers() -> list[dict] | None:
    try:
        response = supabase.table(LEGACY_PAPERS_TABLE).select("id,payload").execute()
    except Exception:
        return None

    rows = response.data or []
    legacy_papers: list[dict] = []
    for row in rows:
        payload = row.get("payload") or {}
        if isinstance(payload, dict) and payload.get("id"):
            legacy_papers.append(payload)

    for paper in legacy_papers:
        upsert_paper(paper)
    return legacy_papers


def _migrate_legacy_calendar_events() -> list[dict] | None:
    try:
        response = supabase.table(LEGACY_CALENDAR_TABLE).select("id,payload").execute()
    except Exception:
        return None

    rows = response.data or []
    legacy_events: list[dict] = []
    for row in rows:
        payload = row.get("payload") or {}
        if isinstance(payload, dict) and payload.get("id"):
            legacy_events.append(payload)

    for event in legacy_events:
        upsert_calendar_event(event)
    return legacy_events


# --------------------------------------------------------------------------
# Reviewer / user lookups (unchanged behavior)
# --------------------------------------------------------------------------


def get_reviewer_info(user_id: str) -> dict | None:
    """Resolve user ID to ReviewerInfo {id, name, avatar, email}.
    
    Looks in:
    1. users table (primary profile)
    2. lab_management_memberships (historical name in this lab)
    3. lab_management_labs (if they are a host)
    """
    if not _is_uuid_str(user_id):
        return None

    # 1. Try users table
    try:
        response = supabase.table("users").select("display_name,email").eq("id", user_id).execute()
        if response.data:
            row = response.data[0]
            name = row.get("display_name")
            email = row.get("email") or ""
            
            # If we have a real name in the profile, we're done.
            if name and not _is_uuid_str(name):
                return _build_reviewer_info(user_id, name, email)
                
            # If no profile name, try memberships table
            name = lookup_user_name_from_memberships(user_id)
            if name and not _is_uuid_str(name):
                return _build_reviewer_info(user_id, name, email)

            # Try host name
            name = lookup_user_name_from_labs(user_id)
            if name and not _is_uuid_str(name):
                return _build_reviewer_info(user_id, name, email)

            # Fallback to email or "Unknown"
            final_name = name or email.split('@')[0] if email else "Unknown"
            return _build_reviewer_info(user_id, final_name, email)
    except Exception:
        pass
    return None


def _build_reviewer_info(user_id: str, name: str, email: str) -> dict:
    initials = "".join([n[0] for n in name.split() if n])[:2].upper()
    if not initials:
        initials = name[0].upper() if name else "U"
    return {
        "id": user_id,
        "name": name,
        "avatar": initials,
        "email": email,
    }


def lookup_user_name_from_memberships(user_id: str) -> str | None:
    try:
        resp = supabase.table("lab_management_memberships").select("display_name").eq("user_id", user_id).limit(1).execute()
        if resp.data:
            return resp.data[0]["display_name"]
    except Exception:
        pass
    return None


def lookup_user_name_from_labs(user_id: str) -> str | None:
    try:
        resp = supabase.table("lab_management_labs").select("host_display_name").eq("host_id", user_id).limit(1).execute()
        if resp.data:
            return resp.data[0]["host_display_name"]
    except Exception:
        pass
    return None


def lookup_user_id(name_or_email: str) -> str | None:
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
    try:
        resp = (
            supabase.table("lab_management_memberships")
            .select("user_id")
            .eq("display_name", display_name)
            .execute()
        )
        if resp.data:
            return resp.data[0]["user_id"]
    except Exception:
        pass
    return None
