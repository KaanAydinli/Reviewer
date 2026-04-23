from __future__ import annotations

from datetime import datetime
from types import SimpleNamespace

from app.db.db import supabase


USERS_TABLE = "users"


def _parse_datetime(value: object) -> datetime:
    if isinstance(value, datetime):
        return value
    if isinstance(value, str):
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    return datetime.utcnow()


def _to_user(row: dict):
    from app.auth.auth_model import User

    payload = dict(row)
    payload["created_at"] = _parse_datetime(payload.get("created_at"))
    return User(**payload)


def get_user_by_id(user_id: str):
    result = supabase.table(USERS_TABLE).select("*").eq("id", user_id).limit(1).execute()
    row = (result.data or [None])[0]
    return _to_user(row) if row else None


def get_user_by_email(email: str):
    result = supabase.table(USERS_TABLE).select("*").eq("email", email).limit(1).execute()
    row = (result.data or [None])[0]
    return _to_user(row) if row else None


def insert_user(payload: dict):
    return supabase.table(USERS_TABLE).insert(payload).execute()


def clear_users() -> None:
    supabase.table(USERS_TABLE).delete().neq("id", "00000000-0000-0000-0000-000000000000").execute()


users_db = SimpleNamespace(clear=clear_users)