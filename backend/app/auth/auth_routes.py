from fastapi import APIRouter, HTTPException, status, Depends, Response

from .auth_schema import RegisterRequest, LoginRequest, TokenResponse
from .auth_service import register_user, login_user
from .dependencies import get_current_user
from .auth_model import User


router = APIRouter(prefix="/auth", tags=["auth"])

# Register a new user
@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(data: RegisterRequest):

    try:
        user = register_user(data)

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
    
# Get Current User
@router.get("/me")
def get_my_profile(current_user: User = Depends(get_current_user)):
    """
    Returns the currently logged-in user's data.
    FastAPI will automatically block requests without a valid token.
    """
    return {
        "id": current_user.id,
        "email": current_user.email,
        "created_at": current_user.created_at
    }

# Secure Logout
@router.post("/logout")
def logout(response: Response):
    """
    Clears the HttpOnly authentication cookie from the browser explicitly.
    """
    response.delete_cookie(key="access_token", httponly=True, samesite="lax")
    return {"message": "Successfully logged out"}