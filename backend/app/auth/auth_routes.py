import os
from fastapi import APIRouter, HTTPException, status, Depends, Response

from .auth_schema import RegisterRequest, LoginRequest, TokenResponse
from .auth_service import register_user, login_user
from .dependencies import get_current_user
from .auth_model import User


from app.config import get_settings

_settings = get_settings()
router = APIRouter(prefix="/auth", tags=["auth"])

# Register a new user and auto-login (sets auth cookie immediately)
@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(data: RegisterRequest, response: Response):

    try:
        user = register_user(data)

        # Auto-login: generate a token and set the cookie immediately after registration.
        # This means the user is authenticated from the moment they sign up,
        # so they can navigate to /dashboard after completing onboarding.
        token = login_user(LoginRequest(email=data.email, password=data.password))
        response.set_cookie(
            key=_settings.AUTH_COOKIE,
            value=token,
            httponly=True,
            secure=_settings.COOKIE_SECURE,
            samesite=_settings.COOKIE_SAMESITE,
            max_age=_settings.COOKIE_MAX_AGE
        )

        return {
            "message": "User registered successfully",
            "user_id": user.id
        }

    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# Login user and return JWT token.
@router.post("/login", response_model=TokenResponse)
def login(data: LoginRequest, response: Response):

    try:
        token = login_user(data)

        # Set strict HttpOnly Cookie so Frontend JS never touch it
        response.set_cookie(
            key=_settings.AUTH_COOKIE,
            value=token,
            httponly=True,
            secure=_settings.COOKIE_SECURE,
            samesite=_settings.COOKIE_SAMESITE,
            max_age=_settings.COOKIE_MAX_AGE
        )

        return {
            "access_token": token,
            "token_type": "bearer"
        }

    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(e),
            headers={"WWW-Authenticate": "Bearer"},
        )
    
# Get Current User
@router.get("/me")
def get_my_profile(current_user: User = Depends(get_current_user)):
    """
    Returns the currently logged-in user's data.
    Includes is_debug=True when DEBUG mode is active (auto-bypass, no real token required).
    The frontend uses this flag to show the sign-in form even when debug is on.
    """
    # is_debug is True only when the DEBUG bypass was used (no real token).
    # A real logged-in user gets is_debug=False even if DEBUG=True.
    is_debug = (
        # CHANGE THIS LINE TO FALSE FOR PRODUCTION
        os.environ.get("DEBUG", "False").lower() == "true"
        and current_user.email == "developer@localhost.com"
    )
    return {
        "id": current_user.id,
        "email": current_user.email,
        "created_at": current_user.created_at,
        "is_debug": is_debug
    }

# Secure Logout
@router.post("/logout")
def logout(response: Response):
    """
    Clears the HttpOnly authentication cookie from the browser explicitly.
    """
    response.delete_cookie(key="access_token", httponly=True, samesite="lax")
    return {"message": "Successfully logged out"}