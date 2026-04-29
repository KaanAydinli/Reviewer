from fastapi import APIRouter
from .service import (
    create_notification,
    get_user_notifications,
    mark_as_read,
    mark_as_important,
    remove_notification,
    remove_all_notifications_for_user,
)
from .schema import CreateNotification, MarkImportantPayload

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.post("/")
def create(data: CreateNotification):
    return create_notification(data.user_id, data.type, data.message)


@router.get("/{user_id}")
def get_notifications(user_id: str):
    # Lazy emission keeps overdue alerts in sync without a scheduler.
    from app.paper.paper_calendar_service import (
        emit_overdue_notifications_for_user,
        emit_review_deadline_reminders_for_user,
    )

    emit_review_deadline_reminders_for_user(user_id)
    emit_overdue_notifications_for_user(user_id)
    return get_user_notifications(user_id)


@router.patch("/{notification_id}/read")
def read(notification_id: str):
    return mark_as_read(notification_id)


@router.patch("/{notification_id}/important")
def important(notification_id: str, payload: MarkImportantPayload):
    return mark_as_important(notification_id, payload.is_important)


@router.delete("/{notification_id}")
def delete(notification_id: str):
    return remove_notification(notification_id)


@router.delete("/user/{user_id}")
def delete_all_for_user(user_id: str):
    return remove_all_notifications_for_user(user_id)