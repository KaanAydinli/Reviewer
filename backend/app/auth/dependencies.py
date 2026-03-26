import os
from fastapi import Depends, HTTPException, status, Request
from fastapi.security import OAuth2PasswordBearer
from jose import jwt, JWTError

from .security import SECRET_KEY, ALGORITHM
from .auth_model import User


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
        return request.cookies.get("access_token")

# This tells FastAPI where the login endpoints are located
oauth2_scheme = OAuth2PasswordBearerWithCookie(tokenUrl="/auth/login", auto_error=False)

# Decode JWT token and return the authenticated user.
def get_current_user(token: str | None = Depends(oauth2_scheme)) -> User:

    DEBUG_MODE = os.environ.get("DEBUG", "False").lower() == "true"
    is_testing = "PYTEST_CURRENT_TEST" in os.environ

    def debug_bypass() -> User:
        """Returns the shared developer bypass user for dev mode."""
        return User.create(email="developer@localhost.com", password_hash="bypass")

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
    for user in get_all_users():
        if user.id == user_id:
            return user  # Real authenticated user

    # User not found (e.g. in-memory DB was cleared after a server restart)
    if DEBUG_MODE and not is_testing:
        return debug_bypass()  # Graceful fallback — don't block development

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="User not found",
        headers={"WWW-Authenticate": "Bearer"},
    )

# Temporary helper to access in-memory users.
def get_all_users():

    from .auth_service import users_db
    return users_db
