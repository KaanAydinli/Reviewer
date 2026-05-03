from app.db.notification_repository import (
    get_notifications,
    insert_notification,
    mark_notification_read,
    mark_notification_important,
    delete_notification,
    delete_all_notifications_for_user,
)
from app.email.email_service import send_email
from app.db.auth_repository import get_user_by_id


def create_notification(user_id: str, type: str, message: str):
    result = insert_notification(user_id=user_id, type=type, message=message)
    return result.data[0] if result.data else {"user_id": user_id, "type": type, "message": message}


def _resolve_user_email(user_id: str) -> str | None:
    """Resolve a user's email via the auth users table."""
    try:
        user = get_user_by_id(user_id)
        if user and user.email:
            return str(user.email)
    except Exception:
        pass
    return None


def create_notification_with_optional_email(
    user_id: str,
    type: str,
    message: str,
    *,
    send_mail: bool = False,
    subject: str | None = None,
    user_email: str | None = None,
    email_message: str | None = None,
):
    """Create in-app notification and optionally fan-out the same message via email.

    Email delivery is decoupled from in-app notification persistence so that a
    DB failure (RLS, FK, type-check constraint) does not prevent the email.
    """
    import sys
    notif = None
    try:
        notif = create_notification(user_id=user_id, type=type, message=message)
    except Exception as e:
        print(
            f"[notify] in-app notification insert failed user_id={user_id} type={type}: {e!r}",
            file=sys.stderr,
            flush=True,
        )

    if send_mail:
        recipient = user_email or _resolve_user_email(user_id)
        if recipient:
            print(
                f"[email-fanout] user_id={user_id} recipient={recipient} subject={subject or f'Team13 Notification: {type}'}",
                file=sys.stderr,
                flush=True,
            )
            try:
                send_email(
                    to=recipient,
                    subject=subject or f"Team13 Notification: {type}",
                    message=email_message or message,
                )
            except Exception as e:
                print(
                    f"[email-fanout] send_email raised user_id={user_id} recipient={recipient}: {e!r}",
                    file=sys.stderr,
                    flush=True,
                )
        else:
            print(
                f"[email-fanout] skipped user_id={user_id} because recipient could not be resolved",
                file=sys.stderr,
                flush=True,
            )

    return notif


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
    return create_notification_with_optional_email(
        user_id=user_id,
        type="deadline",
        message=message,
        send_mail=True,
        subject="Deadline Reminder",
        user_email=user_email,
    )
