import os
from datetime import datetime, timedelta, timezone

from passlib.context import CryptContext
from jose import jwt

# Load secret key from environment or bypass with a fallback for development
SECRET_KEY = os.environ.get("SECRET_KEY", "b3d8c1e7a5f91029384756abcdef1234567890abcdef1234567890abcdef")

ALGORITHM = "HS256"

# Password hashing setup
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# Hash a plain text password using bcrypt.
def hash_password(password: str) -> str:
    return pwd_context.hash(password)

# Verify a plain text password against a hashed password.
def verify_password(password: str, hashed_password: str) -> bool:
    return pwd_context.verify(password, hashed_password)

# Create a JWT access token with the given data and expiration time.
def create_access_token(data: dict, expires_minutes: int = 60) -> str:
    to_encode = data.copy()

    expire = datetime.now(timezone.utc) + timedelta(minutes=expires_minutes)

    to_encode.update({"exp": expire})

    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)

    return encoded_jwt