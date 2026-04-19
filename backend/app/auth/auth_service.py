from typing import Optional

from .auth_model import User
from .auth_schema import RegisterRequest, LoginRequest
from .security import hash_password, verify_password, create_access_token


from app.database import get_db_connection

# Return the user with the given ID if it exists.
def get_user_by_id(user_id: str) -> Optional[User]:
    conn = get_db_connection()
    row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    conn.close()
    if row:
        return User(**dict(row))
    return None

# Return the user with the given email if it exists.
def get_user_by_email(email: str) -> Optional[User]:
    conn = get_db_connection()
    row = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
    conn.close()
    if row:
        return User(**dict(row))
    return None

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

    # Store user in DB
    conn = get_db_connection()
    conn.execute(
        "INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)",
        (user.id, user.email, user.password_hash, user.created_at)
    )
    conn.commit()
    conn.close()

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