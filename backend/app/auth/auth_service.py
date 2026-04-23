from .auth_model import User
from .auth_schema import RegisterRequest, LoginRequest
from .security import hash_password, verify_password, create_access_token

from app.db.auth_repository import (
    get_user_by_email,
    get_user_by_id,
    insert_user,
    users_db,
)

clear_users = users_db.clear

# Register a new user
def register_user(data: RegisterRequest) -> User:
  
    # Check if user already exists
    existing_user = get_user_by_email(data.email)

    if existing_user:
        raise ValueError("This email is already in use. Please sign in instead.")

    # Hash password
    password_hash = hash_password(data.password)

    # Create user object
    user = User.create(
        email=data.email,
        password_hash=password_hash
    )

    # Store user in Supabase
    insert_user(
        {
            "id": user.id,
            "email": user.email,
            "password_hash": user.password_hash,
            "created_at": user.created_at.isoformat(),
        }
    )

    return user

# Authenticate user and return JWT token.
def login_user(data: LoginRequest) -> str:

    user = get_user_by_email(data.email)

    if not user:
        raise ValueError("Invalid email or password")

    # Verify password
    # Not seperating error messages for security concerns.
    if not verify_password(data.password, user.password_hash):
        raise ValueError("Invalid email or password")

    # Create JWT token
    token = create_access_token(
        data={"sub": user.id}
    )

    return token


__all__ = [
    "users_db",
    "clear_users",
    "get_user_by_id",
    "get_user_by_email",
    "register_user",
    "login_user",
]