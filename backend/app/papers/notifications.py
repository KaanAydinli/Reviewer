"""Thin wrapper around the global notifications service.

Keeps paper-side call sites uniform and provides a single place to
add future paper-specific email templating.
"""
from __future__ import annotations

from app.notifications.service import create_notification_with_optional_email


def notify(
    user_id: str,
    *,
    type_: str,
    message: str,
    send_mail: bool = False,
    subject: str | None = None,
    user_email: str | None = None,
    email_message: str | None = None,
) -> None:
    create_notification_with_optional_email(
        user_id=user_id,
        type=type_,
        message=message,
        send_mail=send_mail,
        subject=subject,
        user_email=user_email,
        email_message=email_message,
    )


def notify_many(
    user_ids: list[str],
    *,
    type_: str,
    message: str,
    send_mail: bool = False,
    subject: str | None = None,
    email_message: str | None = None,
) -> None:
    for uid in {*user_ids}:
        try:
            notify(
                uid,
                type_=type_,
                message=message,
                send_mail=send_mail,
                subject=subject,
                email_message=email_message,
            )
        except Exception:
            # Notification failures must never break the calling
            # workflow — log silently and continue.
            continue
