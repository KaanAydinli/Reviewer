import os
from datetime import datetime
from fastapi import Depends, HTTPException, status, Request
from fastapi.security import OAuth2PasswordBearer
from jose import jwt, JWTError

from .security import SECRET_KEY, ALGORITHM
from .auth_model import User

from app.config import get_settings
from .auth_service import get_user_by_id

_settings = get_settings()
DEV_BYPASS_USER_ID = "00000000-0000-0000-0000-000000000001"

# Custom Hybrid OAuth2 Scanner (Checks Headers AND Cookies secretly)
class OAuth2PasswordBearerWithCookie(OAuth2PasswordBearer):
    async def __call__(self, request: Request) -> str | None:
        # Check standard Header exactly like Swagger UI expects
        authorization = request.headers.get("Authorization")
        if authorization:
            scheme, _, param = authorization.partition(" ")
            if scheme.lower() == "bearer":
                return param
                
        # Completely fallback to checking HttpOnly Cookies (for our Next.js frontend UI)
        return request.cookies.get(_settings.AUTH_COOKIE)

# This tells FastAPI where the login endpoints are located
oauth2_scheme = OAuth2PasswordBearerWithCookie(tokenUrl="/auth/login", auto_error=False)

# Decode JWT token and return the authenticated user.
def get_current_user(token: str | None = Depends(oauth2_scheme)) -> User:

    DEBUG_MODE = _settings.DEBUG
    is_testing = "PYTEST_CURRENT_TEST" in os.environ

    def debug_bypass() -> User:
        """Returns the stable developer bypass user for dev mode."""
        return User(
            id=DEV_BYPASS_USER_ID,
            email="developer@localhost.com",
            password_hash="bypass",
            created_at=datetime.fromisoformat("2026-01-01T00:00:00")
        )

    # ── No token at all ──────────────────────────────────────────────────────
    if not token:
        if DEBUG_MODE and not is_testing:
            return debug_bypass()  # Teammates can access protected routes directly
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # ── Try decoding the real JWT ─────────────────────────────────────────────
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id: str | None = payload.get("sub")
        if user_id is None:
            raise JWTError("Missing sub claim")

    except JWTError:
        # Bad / expired token — in debug mode fall back gracefully instead of 401
        # (handles the common case of server restart wiping the in-memory DB)
        if DEBUG_MODE and not is_testing:
            return debug_bypass()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # ── Look up the user in the database ─────────────────────────────────────
    user = get_user_by_id(user_id)
    if user:
        return user  # Real authenticated user

    # User not found (e.g. database was cleared or user deleted)
    if DEBUG_MODE and not is_testing:
        return debug_bypass()  # Graceful fallback — don't block development

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="User not found",
        headers={"WWW-Authenticate": "Bearer"},
    )
