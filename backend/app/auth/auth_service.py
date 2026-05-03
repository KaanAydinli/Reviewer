from .auth_model import User
from .auth_schema import RegisterRequest, LoginRequest
from .security import hash_password, verify_password, create_access_token
from app.email.email_service import send_email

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
        raise ValueError("There is no account with this email address. Please first sign up.")

    # Verify password
    # Not seperating error messages for security concerns.
    if not verify_password(data.password, user.password_hash):
        raise ValueError("Invalid email or password")

    # Create JWT token
    token = create_access_token(
        data={"sub": user.id}
    )

    return token


def forgot_password(email: str) -> bool:
    """
    Initiates the forgot password flow.
    Raises ValueError if user is not found.
    """
    user = get_user_by_email(email)
    if not user:
        raise ValueError(f"No account found with email address '{email}'. Please check and try again.")

    # Create a short-lived reset token (15 mins)
    reset_token = create_access_token(data={"sub": user.id, "type": "reset"}, expires_minutes=15)

    # In a real app, we'd send an email here.
    # For now, we log it to the database so we can "see" it.
    from app.config import get_settings
    from app.db.email_repository import insert_email
    
    settings = get_settings()
    reset_link = f"{settings.FRONTEND_BASE_URL}/auth/reset-password?token={reset_token}"
    
    message = f"Hello,\n\nYou requested a password reset. Please click the link below to set a new password:\n\n{reset_link}\n\nThis link will expire in 15 minutes."

    send_email(
        to=user.email,
        subject="Password Reset Request",
        message=message,
    )
    
    # Also print to console in dev mode so the developer can grab the link
    if settings.DEBUG:
        print(f"\n[DEBUG] Password reset link for {user.email}:")
        print(f"        {reset_link}\n")

    return True


def reset_password_with_token(token: str, new_password: str) -> None:
    """
    Validates the reset token and updates the user's password.
    """
    from jose import jwt, JWTError
    from .security import SECRET_KEY, ALGORITHM
    from app.db.auth_repository import update_user_password

    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id = payload.get("sub")
        token_type = payload.get("type")

        if not user_id or token_type != "reset":
            raise ValueError("Invalid or expired reset token")

        # Hash new password and update
        password_hash = hash_password(new_password)
        update_user_password(user_id, password_hash)
    except JWTError:
        raise ValueError("Invalid or expired reset token")

def update_profile(user_id: str, data: dict) -> User:
    from app.db.auth_repository import update_user_profile, get_user_by_id
    from app.db.lab_repository import update_membership_display_name, update_lab_host_display_name

    payload = {k: v for k, v in data.items() if v is not None}
    if payload:
        update_user_profile(user_id, payload)
        
        # If display_name changed, propagate to all labs/memberships
        if "display_name" in payload:
            name = payload["display_name"]
            update_membership_display_name(user_id, name)
            update_lab_host_display_name(user_id, name)
    
    updated_user = get_user_by_id(user_id)
    if not updated_user:
        raise ValueError("User not found after update")
    return updated_user

def change_password(user_id: str, old_password: str, new_password: str) -> None:
    from app.db.auth_repository import update_user_password
    user = get_user_by_id(user_id)
    if not user or not verify_password(old_password, user.password_hash):
        raise ValueError("Incorrect current password")
    update_user_password(user_id, hash_password(new_password))

def delete_user_account(user_id: str, password_confirmation: str) -> None:
    from app.db.auth_repository import delete_user
    user = get_user_by_id(user_id)
    if not user or not verify_password(password_confirmation, user.password_hash):
        raise ValueError("Incorrect password. Deletion denied.")
    delete_user(user_id)


__all__ = [
    "users_db",
    "clear_users",
    "get_user_by_id",
    "get_user_by_email",
    "register_user",
    "login_user",
    "forgot_password",
    "reset_password_with_token",
]