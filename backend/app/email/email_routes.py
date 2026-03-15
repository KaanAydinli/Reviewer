from fastapi import APIRouter
from pydantic import BaseModel
from .email_service import send_email

router = APIRouter()

class EmailRequest(BaseModel):
    to: str
    subject: str
    message: str

@router.post("/send-email")
def send_email_route(data: EmailRequest):

    send_email(data.to, data.subject, data.message)

    return {"status": "sent"}