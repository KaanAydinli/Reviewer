from typing import Optional

from .auth_model import User
from .auth_schema import RegisterRequest, LoginRequest
from .security import hash_password, verify_password, create_access_token


# Temporary in-memory user database
users_db: list[User] = []

# Return the user with the given email if it exists.
def get_user_by_email(email: str) -> Optional[User]:
    
    for user in users_db:
        if user.email == email:
            return user
    return None

# Register a new user
def register_user(data: RegisterRequest) -> User:
  
    # Check if user already exists
    existing_user = get_user_by_email(data.email)

    if existing_user:
        raise ValueError("User with this email already exists")

    # Hash password
    password_hash = hash_password(data.password)

    # Create user
    user = User.create(
        email=data.email,
        password_hash=password_hash
    )

    # Store user in temporary DB
    users_db.append(user)

    return user

# Authenticate user and return JWT token.
def login_user(data: LoginRequest) -> str:

    user = get_user_by_email(data.email)

    if not user:
        raise ValueError("Invalid email or password")

    # Verify password
    if not verify_password(data.password, user.password_hash):
        
        # Not seperating error messages beacuse of security concerns.
        raise ValueError("Invalid email or password")

    # Create JWT token
    token = create_access_token(
        data={"sub": user.id}
    )

    return token