from pydantic import BaseModel

class CreateNotification(BaseModel):
    user_id: str
    type: str
    message: str