from datetime import datetime, timezone
from uuid import uuid4
from pydantic import BaseModel

class Score(BaseModel):
    id: str
    lab_id: str
    user_id: str
    role: str
    points: int
    reason: str
    source: str = "human"
    created_at: datetime

    @staticmethod
    def create(
        lab_id: str,
        user_id: str,
        role: str,
        points: int,
        reason: str,
        source: str = "human",
    ):
        return Score(
            id=str(uuid4()),
            lab_id=lab_id,
            user_id=user_id,
            role=role,
            points=points,
            reason=reason,
            source=source,
            created_at=datetime.now(timezone.utc),
        )