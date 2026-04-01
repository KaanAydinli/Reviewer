from .model import Notification
from app.email.email_service import send_email

notifications_db = []

def create_notification(user_id: str, type: str, message: str):
    notif = Notification.create(user_id, type, message)
    notifications_db.append(notif)
    return notif


def get_user_notifications(user_id: str):
    return [n for n in notifications_db if n.user_id == user_id]


def mark_as_read(notification_id: str):
    for n in notifications_db:
        if n.id == notification_id:
            n.is_read = True
            return n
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