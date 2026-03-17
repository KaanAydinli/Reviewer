from fastapi import APIRouter
from .service import create_notification, get_user_notifications, mark_as_read
from .schema import CreateNotification

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.post("/")
def create(data: CreateNotification):
    return create_notification(data.user_id, data.type, data.message)


@router.get("/{user_id}")
def get_notifications(user_id: str):
    return get_user_notifications(user_id)


@router.patch("/{notification_id}/read")
def read(notification_id: str):
    return mark_as_read(notification_id)