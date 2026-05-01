"""
Central settings module. Reads from environment variables / .env file.
All other modules should import from here rather than reading os.environ directly.
"""
from __future__ import annotations

import os
from functools import lru_cache


def _env_bool(name: str, default: bool) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def _is_local_http_url(url: str) -> bool:
    normalized = url.strip().lower()
    return normalized.startswith("http://localhost") or normalized.startswith("http://127.0.0.1")


class Settings:
    # Runtime mode
    DEBUG: bool = _env_bool("DEBUG", False)

    # Frontend base URL (used for invite link generation)
    FRONTEND_BASE_URL: str = os.getenv("FRONTEND_BASE_URL", "http://localhost:3000")

    # Cookies
    # Allow explicit override from env. If not set, default to non-secure cookies
    # for local HTTP development so browsers do not drop the auth cookie.
    COOKIE_SECURE: bool = _env_bool(
        "COOKIE_SECURE",
        default=(not DEBUG and not _is_local_http_url(FRONTEND_BASE_URL)),
    )
    COOKIE_SAMESITE: str = os.getenv(
        "COOKIE_SAMESITE",
        "none" if COOKIE_SECURE else "lax",
    ).strip().lower()
    if COOKIE_SAMESITE not in {"lax", "strict", "none"}:
        COOKIE_SAMESITE = "none" if COOKIE_SECURE else "lax"
    COOKIE_MAX_AGE: int = 60 * 60 * 24 * 14  # 14 days

    # Lab session cookie name — shared constant so all modules use the same key
    LAB_SESSION_COOKIE: str = "lab_session"

    # Auth cookie written by the auth system (JWT / session token).
    # The lab layer reads this to resolve the current user's identity.
    # Standardizing on 'access_token' as it's already used in many places.
    AUTH_COOKIE: str = "access_token"

    # Admin secret — a shared token that must be sent along with admin login.
    # Set a long random string in .env. Default is only safe for local dev.
    ADMIN_SECRET: str = os.getenv("ADMIN_SECRET", "change-me-admin-secret")


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
