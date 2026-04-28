from pydantic import BaseModel, EmailStr
from uuid import uuid4
from datetime import datetime, timezone

class User(BaseModel):
    id: str
    email: EmailStr
    password_hash: str
    display_name: str | None = None
    institution: str | None = None
    research_area: str | None = None
    language: str | None = "English"
    region: str | None = "GMT+3 (Istanbul)"
    auth_provider: str = "local"
    created_at: datetime

    # Create a new user object with a unique ID and timestamp.
    @staticmethod
    def create(email: str, password_hash: str):
        return User(
            id=str(uuid4()),
            email=email,
            password_hash=password_hash,
            display_name=None,
            institution=None,
            language="English",
            region="GMT+3 (Istanbul)",
            created_at=datetime.now(timezone.utc)
        )