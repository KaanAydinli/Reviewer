import os
from fastapi import APIRouter, HTTPException, status, Depends, Response
import requests
from requests.exceptions import HTTPError, RequestException

from .auth_schema import (
    RegisterRequest, 
    LoginRequest, 
    TokenResponse, 
    GoogleLoginRequest, 
    ForgotPasswordRequest, 
    ResetPasswordRequest,
    UpdateProfileRequest,
    ChangePasswordRequest,
    DeleteAccountRequest
)
from .auth_service import register_user, login_user
from .dependencies import get_current_user
from .auth_model import User


from app.config import get_settings

_settings = get_settings()
router = APIRouter(prefix="/auth", tags=["auth"])

# ---------- Registration & Login ----------

@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(data: RegisterRequest, response: Response):

    try:
        user = register_user(data)

        # Auto-login after registration: user is immediately authenticated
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


@router.post("/login", response_model=TokenResponse)
def login(data: LoginRequest, response: Response):

    try:
        token = login_user(data)

        # HttpOnly cookie prevents frontend JS access to auth token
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


# ---------- Social & Third-party Auth ----------

@router.post("/google", response_model=TokenResponse)
def google_login(data: GoogleLoginRequest, response: Response):
    """Verify Google token, auto-register new users, issue HttpOnly cookie."""
    try:
        # Fetch user info from Google
        try:
            google_res = requests.get(
                "https://www.googleapis.com/oauth2/v3/userinfo",
                headers={"Authorization": f"Bearer {data.access_token}"},
                timeout=10,
            )
            google_res.raise_for_status()
        except HTTPError as e:
            error_body = e.response.text if e.response is not None else str(e)
            raise ValueError(f"Google API rejected token: {error_body}") from e
        except RequestException as e:
            raise ValueError(f"Failed to reach Google API: {e}") from e

        idinfo = google_res.json()
        email = idinfo.get("email")
        if not email:
            raise ValueError("Google token did not contain an email address.")

        # Register new users automatically on first Google login
        from .auth_service import get_user_by_email
        from .security import create_access_token

        user = get_user_by_email(email)
        is_new_user = False

        if user is None:
            is_new_user = True
            import secrets
            random_password = secrets.token_urlsafe(32)
            user = register_user(RegisterRequest(email=email, password=random_password))
            # Mark provider source
            from app.db.auth_repository import update_user_profile
            update_user_profile(user.id, {"auth_provider": "google"})
            user.auth_provider = "google"

        # Issue our own secure access token (not Google's)
        access_token = create_access_token(data={"sub": user.id})
        response.set_cookie(
            key=_settings.AUTH_COOKIE,
            value=access_token,
            httponly=True,
            secure=_settings.COOKIE_SECURE,
            samesite=_settings.COOKIE_SAMESITE,
            max_age=_settings.COOKIE_MAX_AGE,
        )

        return {"access_token": access_token, "token_type": "bearer", "is_new_user": is_new_user}

    except ValueError as e:
        raise HTTPException(status_code=401, detail=f"Invalid Google token: {str(e)}")


# ---------- User Profile ----------

@router.get("/me")
def get_my_profile(current_user: User = Depends(get_current_user)):
    """Return current user with debug flag (only true for developer@localhost in DEBUG mode)."""
    # Debug flag is only true when bypass was used; real auth always gets is_debug=False
    is_debug = (
        os.environ.get("DEBUG", "False").lower() == "true"
        and current_user.email == "developer@localhost.com"
    )
    from app.db.auth_repository import is_admin as _is_admin
    return {
        "id": current_user.id,
        "email": current_user.email,
        "display_name": current_user.display_name,
        "university": current_user.university,
        "photo_url": current_user.photo_url,
        "language": current_user.language,
        "region": current_user.region,
        "auth_provider": current_user.auth_provider,
        "created_at": current_user.created_at,
        "is_debug": is_debug,
        "is_admin": _is_admin(current_user.id),
    }

# ---------- Password & Account ----------

@router.post("/forgot-password")
def forgot_password_route(data: ForgotPasswordRequest):
    """Send password reset link to user's email."""
    from .auth_service import forgot_password
    try:
        forgot_password(data.email)
        return {"message": "Password reset link sent."}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/reset-password")
def reset_password_route(data: ResetPasswordRequest):
    """Reset password using valid token."""
    from .auth_service import reset_password_with_token
    try:
        reset_password_with_token(data.token, data.new_password)
        return {"message": "Password has been successfully reset."}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.patch("/change-password")
def change_password_route(data: ChangePasswordRequest, current_user: User = Depends(get_current_user)):
    """Change current user's password."""
    from .auth_service import change_password
    try:
        change_password(current_user.id, data.old_password, data.new_password)
        return {"message": "Password changed successfully"}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.delete("/me")
def delete_account_route(data: DeleteAccountRequest, response: Response, current_user: User = Depends(get_current_user)):
    """Permanently delete user account and all associated data."""
    from .auth_service import delete_user_account
    try:
        delete_user_account(current_user.id, data.password)
        # Clear all auth cookies after deletion
        response.delete_cookie(key=_settings.AUTH_COOKIE)
        response.delete_cookie(key=_settings.LAB_SESSION_COOKIE)
        return {"message": "Account deleted successfully"}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.patch("/profile")
def update_profile_route(data: UpdateProfileRequest, current_user: User = Depends(get_current_user)):
    """Update user's profile information."""
    from .auth_service import update_profile
    update_profile(current_user.id, data.dict())
    return {"message": "Profile updated successfully"}

# ---------- Session Management ----------

@router.post("/logout")
def logout(response: Response):
    """
    Clears the HttpOnly authentication cookie from the browser explicitly.
    """
    response.delete_cookie(
        key=_settings.AUTH_COOKIE,
        httponly=True,
        secure=_settings.COOKIE_SECURE,
        samesite=_settings.COOKIE_SAMESITE,
    )
    response.delete_cookie(
        key=_settings.LAB_SESSION_COOKIE,
        httponly=True,
        secure=_settings.COOKIE_SECURE,
        samesite=_settings.COOKIE_SAMESITE,
    )
    return {"message": "Successfully logged out"}