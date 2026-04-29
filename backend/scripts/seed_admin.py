"""Seed (or reset) the dev admin account.

Usage:
    cd backend && source venv/bin/activate
    python scripts/seed_admin.py

Idempotent: re-running just resets the password and re-grants admin.
Reads SUPABASE_URL / SUPABASE_KEY from backend/.env (so it follows
whichever Supabase the backend is currently pointed at — local or prod).
"""
from __future__ import annotations

import os
import sys
from pathlib import Path

# Make `app.*` importable when run from anywhere
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from dotenv import load_dotenv

load_dotenv(ROOT / ".env", override=True)

from app.auth.security import hash_password  # noqa: E402
from app.db.db import supabase  # noqa: E402

EMAIL = "admin@example.com"
PASSWORD = "1234"
DISPLAY_NAME = "Admin"


def main() -> None:
    print(f"→ Supabase: {os.getenv('SUPABASE_URL')}")
    print(f"→ Seeding admin: {EMAIL} / {PASSWORD}")

    pw_hash = hash_password(PASSWORD)

    existing = (
        supabase.table("users").select("id").eq("email", EMAIL).execute().data or []
    )
    if existing:
        user_id = existing[0]["id"]
        supabase.table("users").update(
            {"password_hash": pw_hash, "display_name": DISPLAY_NAME}
        ).eq("id", user_id).execute()
        print(f"  · updated existing user {user_id}")
    else:
        res = (
            supabase.table("users")
            .insert(
                {
                    "email": EMAIL,
                    "password_hash": pw_hash,
                    "display_name": DISPLAY_NAME,
                }
            )
            .execute()
        )
        user_id = res.data[0]["id"]
        print(f"  · created user {user_id}")

    supabase.table("admins").upsert({"user_id": user_id}).execute()
    print(f"  · granted admin")

    secret = os.getenv("ADMIN_SECRET", "(not set in .env)")
    print()
    print("✓ Done. Login at /dashboard/admin with:")
    print(f"    email        : {EMAIL}")
    print(f"    password     : {PASSWORD}")
    print(f"    admin_secret : {secret}")


if __name__ == "__main__":
    main()
