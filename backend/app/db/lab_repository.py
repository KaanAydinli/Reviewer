from app.db.db import supabase
import time

import httpx


LAB_TABLE = "lab_management_labs"
MEMBERSHIP_TABLE = "lab_management_memberships"


def _execute_with_retry(factory, retries: int = 2, base_delay: float = 0.2):
    """Retry transient transport-level failures from Supabase/httpx."""
    for attempt in range(retries + 1):
        try:
            return factory().execute()
        except (httpx.RemoteProtocolError, httpx.ReadError, httpx.ConnectError, httpx.TransportError):
            if attempt >= retries:
                raise
            time.sleep(base_delay * (2 ** attempt))


def get_lab_by_id(lab_id: str):
    return _execute_with_retry(
        lambda: supabase.table(LAB_TABLE).select("*").eq("id", lab_id).limit(1)
    )


def get_lab_by_invite_code(invite_code: str):
    return _execute_with_retry(
        lambda: supabase.table(LAB_TABLE)
        .select("*")
        .eq("invite_code", invite_code)
        .limit(1)
    )


def get_lab_by_name_case_insensitive(name: str):
    # PostgreSQL ILIKE provides case-insensitive exact matching when no wildcards are used.
    return _execute_with_retry(
        lambda: supabase.table(LAB_TABLE).select("*").ilike("name", name).limit(1)
    )


def get_lab_by_host_id(host_id: str):
    return _execute_with_retry(
        lambda: supabase.table(LAB_TABLE).select("*").eq("host_id", host_id).limit(1)
    )


def insert_lab(payload: dict):
    return _execute_with_retry(lambda: supabase.table(LAB_TABLE).insert(payload))


def update_lab(lab_id: str, updates: dict):
    return _execute_with_retry(
        lambda: supabase.table(LAB_TABLE).update(updates).eq("id", lab_id)
    )


def delete_lab(lab_id: str):
    return _execute_with_retry(
        lambda: supabase.table(LAB_TABLE).delete().eq("id", lab_id)
    )


def list_memberships_by_user(user_id: str):
    return _execute_with_retry(
        lambda: supabase.table(MEMBERSHIP_TABLE)
        .select("*")
        .eq("user_id", user_id)
        .order("joined_at")
    )


def list_memberships_by_lab(lab_id: str):
    return _execute_with_retry(
        lambda: supabase.table(MEMBERSHIP_TABLE)
        .select("*, users!inner(email)")
        .eq("lab_id", lab_id)
        .order("joined_at")
    )


def get_membership(user_id: str, lab_id: str):
    return _execute_with_retry(
        lambda: supabase.table(MEMBERSHIP_TABLE)
        .select("*")
        .eq("user_id", user_id)
        .eq("lab_id", lab_id)
        .limit(1)
    )


def insert_membership(payload: dict):
    return _execute_with_retry(lambda: supabase.table(MEMBERSHIP_TABLE).insert(payload))


def delete_membership(user_id: str, lab_id: str):
    return _execute_with_retry(
        lambda: supabase.table(MEMBERSHIP_TABLE)
        .delete()
        .eq("user_id", user_id)
        .eq("lab_id", lab_id)
    )


def delete_memberships_by_lab(lab_id: str):
    return _execute_with_retry(
        lambda: supabase.table(MEMBERSHIP_TABLE).delete().eq("lab_id", lab_id)
    )


def get_all_labs_raw():
    """Return all rows from the labs table (admin use)."""
    return _execute_with_retry(
        lambda: supabase.table(LAB_TABLE).select("*").order("created_at")
    )


def get_all_host_ids() -> list[str]:
    """Return a deduplicated list of host_id values from all labs."""
    result = _execute_with_retry(
        lambda: supabase.table(LAB_TABLE).select("host_id")
    )
    rows = result.data or []
    seen: set[str] = set()
    out: list[str] = []
    for row in rows:
        hid = row.get("host_id")
        if hid and hid not in seen:
            seen.add(hid)
            out.append(hid)
    return out
def update_membership_display_name(user_id: str, display_name: str):
    return _execute_with_retry(
        lambda: supabase.table(MEMBERSHIP_TABLE)
        .update({"display_name": display_name})
        .eq("user_id", user_id)
    )


def update_lab_host_display_name(user_id: str, display_name: str):
    return _execute_with_retry(
        lambda: supabase.table(LAB_TABLE)
        .update({"host_display_name": display_name})
        .eq("host_id", user_id)
    )
