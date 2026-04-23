"""
Central settings module. Reads from environment variables / .env file.
All other modules should import from here rather than reading os.environ directly.
"""
from __future__ import annotations

import os
from functools import lru_cache


class Settings:
    # Runtime mode
    DEBUG: bool = os.getenv("DEBUG", "false").strip().lower() == "true"

    # Cookies
    COOKIE_SECURE: bool = not DEBUG  # True in production (HTTPS), False in dev
    COOKIE_SAMESITE: str = "lax" if DEBUG else "none"
    COOKIE_MAX_AGE: int = 60 * 60 * 24 * 14  # 14 days

    # Lab session cookie name — shared constant so all modules use the same key
    LAB_SESSION_COOKIE: str = "lab_session"

    # Auth cookie written by the auth system (JWT / session token).
    # The lab layer reads this to resolve the current user's identity.
    # Standardizing on 'access_token' as it's already used in many places.
    AUTH_COOKIE: str = "access_token"

    # Frontend base URL (used for invite link generation)
    FRONTEND_BASE_URL: str = os.getenv("FRONTEND_BASE_URL", "http://localhost:3000")


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
