from fastapi import APIRouter, HTTPException, status, Depends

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
def login(data: LoginRequest):

    try:
        token = login_user(data)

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