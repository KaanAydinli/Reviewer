"""
Quick utility to inspect and fix user accounts in Supabase.

Usage (from the backend/ directory):
    python scripts/check_users.py              # list all users + admins
    python scripts/check_users.py reset        # interactive password reset
"""

import sys
import os

# Make sure the app package is importable when run from backend/
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from app.db.db import supabase
from app.auth.security import hash_password


def list_users():
    result = supabase.table("users").select("id, email, created_at").order("created_at").execute()
    users = result.data or []

    if not users:
        print("No users found in the database.")
        return

    print(f"\n{'#':<4} {'Email':<40} {'ID':<38} {'Created'}")
    print("-" * 100)
    for i, u in enumerate(users, 1):
        print(f"{i:<4} {u['email']:<40} {u['id']:<38} {u.get('created_at', '')[:19]}")
    print(f"\nTotal: {len(users)} user(s)")


def list_admins():
    result = supabase.table("admins").select("user_id").execute()
    admin_ids = {row["user_id"] for row in (result.data or [])}

    if not admin_ids:
        print("\nNo admin accounts found in the admins table.")
        return

    print("\nAdmin users:")
    for uid in admin_ids:
        u = supabase.table("users").select("email").eq("id", uid).limit(1).execute()
        email = u.data[0]["email"] if u.data else "(email not found)"
        print(f"  {uid}  ->  {email}")


def reset_password():
    email = input("\nEnter the email address to reset: ").strip()
    if not email:
        print("Aborted.")
        return

    result = supabase.table("users").select("id, email").eq("email", email).limit(1).execute()
    if not result.data:
        print(f"No user found with email: {email}")
        return

    user = result.data[0]
    new_password = input(f"New password for {email}: ").strip()
    if len(new_password) < 8:
        print("Password must be at least 8 characters.")
        return

    new_hash = hash_password(new_password)
    supabase.table("users").update({"password_hash": new_hash}).eq("id", user["id"]).execute()
    print(f"\nPassword reset successfully for {email}")
    print("You can now log in at http://localhost:8000/docs or via the app.")


if __name__ == "__main__":
    mode = sys.argv[1] if len(sys.argv) > 1 else "list"

    if mode == "list":
        list_users()
        list_admins()
    elif mode == "reset":
        list_users()
        reset_password()
    else:
        print(f"Unknown mode '{mode}'. Use: list | reset")
