from app.db.notification_repository import (
    get_notifications,
    insert_notification,
    mark_notification_read,
    mark_notification_important,
    delete_notification,
    delete_all_notifications_for_user,
)
from app.email.email_service import send_email

def create_notification(user_id: str, type: str, message: str):
    result = insert_notification(user_id=user_id, type=type, message=message)
    return result.data[0] if result.data else {"user_id": user_id, "type": type, "message": message}


def get_user_notifications(user_id: str):
    result = get_notifications(user_id)
    return result.data or []


def mark_as_read(notification_id: str):
    result = mark_notification_read(notification_id)
    return result.data[0] if result.data else None


def mark_as_important(notification_id: str, is_important: bool):
    result = mark_notification_important(notification_id, is_important)
    return result.data[0] if result.data else None


def remove_notification(notification_id: str):
    delete_notification(notification_id)
    return {"ok": True}


def remove_all_notifications_for_user(user_id: str):
    delete_all_notifications_for_user(user_id)
    return {"ok": True}


def create_deadline_notification(user_id: str, user_email: str, message: str):

    notif = create_notification(
        user_id=user_id,
        type="deadline",
        message=message
    )

    # email gönder
    send_email(
        to=user_email,
        subject="Deadline Reminder",
        message=message
    )

    return notif