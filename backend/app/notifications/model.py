from datetime import datetime
from pydantic import BaseModel
from uuid import uuid4

class Notification(BaseModel):
    id: str
    user_id: str
    type: str
    message: str
    created_at: datetime
    is_read: bool = False
    is_important: bool = False

    @staticmethod
    def create(user_id: str, type: str, message: str):
        return Notification(
            id=str(uuid4()),
            user_id=user_id,
            type=type,
            message=message,
            created_at=datetime.utcnow(),
            is_read=False,
            is_important=False,
        )