import os
import json
from fastapi import APIRouter, HTTPException, status, Depends, Response
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError

from .auth_schema import RegisterRequest, LoginRequest, TokenResponse, GoogleLoginRequest
from .auth_service import register_user, login_user
from .dependencies import get_current_user
from .auth_model import User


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
            key="access_token",
            value=token,
            httponly=True,
            secure=False,  # Change to True in production with HTTPS
            samesite="lax",
            max_age=3600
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
            key="access_token",
            value=token,
            httponly=True,
            secure=False, # Wait until HTTPS Production
            samesite="lax",
            max_age=3600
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


@router.post("/google", response_model=TokenResponse)
def google_login(data: GoogleLoginRequest, response: Response):
    """
    Verifies the Google access token sent from the frontend.
    If the user doesn't exist in our DB, they are registered safely.
    If they do exist, we log them in and issue our own HttpOnly cookie.
    """
    try:
        # 1. Fetch user info from Google
        req = Request(
            "https://www.googleapis.com/oauth2/v3/userinfo",
            headers={"Authorization": f"Bearer {data.access_token}"},
        )
        try:
            with urlopen(req, timeout=10) as google_res:
                body = google_res.read().decode("utf-8")
                status_code = google_res.getcode()
        except HTTPError as e:
            error_body = e.read().decode("utf-8", errors="replace")
            raise ValueError(f"Google API rejected token: {error_body}") from e
        except URLError as e:
            raise ValueError(f"Failed to reach Google API: {e.reason}") from e

        if status_code != 200:
            raise ValueError("Google API rejected token.")

        idinfo = json.loads(body)
        email = idinfo.get("email")
        if not email:
            raise ValueError("Google token did not contain an email address.")
            
        name = idinfo.get("name", email.split("@")[0])

        # 2. Check if user exists, if not, create them
        try:
            # Attempt to login using a mock flow or check DB
            # We don't have a direct DB lookup in auth_service yet without a password, 
            # so we will bypass password Auth and mint a token directly.
            # But wait, auth_service might require standard login. Let's do a secure bypass:
            pass # Handled below
        except Exception:
            pass

        from .auth_service import get_user_by_email, users_db
        from .security import hash_password, create_access_token
        
        user = get_user_by_email(email)
        is_new_user = False
        
        if not user:
            is_new_user = True
            # Register them automatically with a strong random password they'll never use
            import secrets
            random_password = secrets.token_urlsafe(32)
            user = User.create(
                email=email,
                password_hash=hash_password(random_password)
            )
            users_db.append(user)

        # 3. Generate OUR secure access token
        access_token = create_access_token(data={"sub": user.id})

        # 4. Set HttpOnly Cookie
        response.set_cookie(
            key="access_token",
            value=access_token,
            httponly=True,
            secure=os.environ.get("DEBUG", "False").lower() != "true",
            samesite="lax",
            max_age=3600
        )

        return {"access_token": access_token, "token_type": "bearer", "is_new_user": is_new_user}

    except ValueError as e:
        raise HTTPException(status_code=401, detail=f"Invalid Google token: {str(e)}")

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