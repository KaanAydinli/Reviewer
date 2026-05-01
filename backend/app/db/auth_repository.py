from __future__ import annotations

from datetime import datetime
import time
from types import SimpleNamespace

import httpx

from app.db.db import supabase


USERS_TABLE = "users"


def _execute_with_retry(query):
    for attempt in range(2):
        try:
            return query.execute()
        except httpx.TransportError:
            if attempt == 1:
                raise
            time.sleep(0.2)


def _parse_datetime(value: object) -> datetime:
    if isinstance(value, datetime):
        return value
    if isinstance(value, str):
        # Python 3.10's fromisoformat only handles 0, 3, or 6 fractional digits.
        # Supabase can return 5 or 7 digits, so we normalize to exactly 6.
        import re
        normalized = re.sub(
            r'\.(\d+)',
            lambda m: '.' + (m.group(1) + '000000')[:6],
            value.replace('Z', '+00:00'),
        )
        return datetime.fromisoformat(normalized)
    return datetime.utcnow()


def _to_user(row: dict):
    from app.auth.auth_model import User

    payload = dict(row)
    payload["created_at"] = _parse_datetime(payload.get("created_at"))
    return User(**payload)


def get_user_by_id(user_id: str):
    result = _execute_with_retry(
        supabase.table(USERS_TABLE).select("*").eq("id", user_id).limit(1)
    )
    row = (result.data or [None])[0]
    return _to_user(row) if row else None


def get_user_by_email(email: str):
    result = _execute_with_retry(
        supabase.table(USERS_TABLE).select("*").eq("email", email).limit(1)
    )
    row = (result.data or [None])[0]
    return _to_user(row) if row else None


def insert_user(payload: dict):
    res = supabase.table(USERS_TABLE).insert(payload).execute()
    return res


def clear_users() -> None:
    supabase.table(USERS_TABLE).delete().neq("id", "00000000-0000-0000-0000-000000000000").execute()


def update_user_password(user_id: str, password_hash: str):
    res = supabase.table(USERS_TABLE).update({"password_hash": password_hash}).eq("id", user_id).execute()
    return res


def update_user_profile(user_id: str, payload: dict):
    """Update user profile fields like display_name, university, photo_url, language, region."""
    res = supabase.table(USERS_TABLE).update(payload).eq("id", user_id).execute()
    return res


def delete_user(user_id: str):
    """
    Permanently deletes a user and all their associated data.
    Foreign key cascades should handle related records if configured in Supabase,
    otherwise we'd need manual cleanup here.
    """
    return supabase.table(USERS_TABLE).delete().eq("id", user_id).execute()


users_db = SimpleNamespace(clear=clear_users)


# ---------------------------------------------------------------------------
# Admin helpers
# ---------------------------------------------------------------------------
#
# These two functions are the gatekeepers for admin privilege. The only way
# to become an admin is to have a row inserted into the admins table directly
# by another admin (or a DBA running the migration script). There's no
# self-promotion path anywhere in the regular user flow.

ADMINS_TABLE = "admins"


def is_admin(user_id: str) -> bool:
    """Check whether the given user has admin privileges."""
    result = supabase.table(ADMINS_TABLE).select("user_id").eq("user_id", user_id).limit(1).execute()
    return bool(result.data)


def promote_to_admin(user_id: str) -> None:
    """Grant admin access to an existing user. Idempotent — safe to call twice."""
    supabase.table(ADMINS_TABLE).upsert({"user_id": user_id}).execute()
