from .service import create_notification
from app.email.email_service import send_email


def dispatch_event(event_type: str, user_id: str, user_email: str, data: dict):

    if event_type == "chat_message":
        create_notification(
            user_id,
            "chat",
            f"New message from {data['sender']}"
        )

    elif event_type == "paper_submitted":
        create_notification(
            user_id,
            "paper",
            f"A new paper '{data['title']}' was submitted."
        )

    elif event_type == "task_assigned":
        create_notification(
            user_id,
            "task",
            f"You have been assigned task: {data['task_name']}"
        )

    elif event_type == "reviewer_declined":
        reviewer_name = data.get("reviewer_name", "A reviewer")
        paper_title = data.get("paper_title", "the paper")
        reason = data.get("reason", "No reason provided")
        create_notification(
            user_id,
            "task",
            f"{reviewer_name} declined review for '{paper_title}'. Reason: {reason}"
        )

    elif event_type == "deadline":
        message = f"Reminder: '{data['title']}' deadline is approaching."

        create_notification(
            user_id,
            "deadline",
            message
        )

        send_email(
            to=user_email,
            subject="Deadline Reminder",
            message=message
        )

    elif event_type == "overdue":
        message = f"Your review time is over for '{data['title']}'."

        create_notification(
            user_id,
            "overdue",
            message
        )