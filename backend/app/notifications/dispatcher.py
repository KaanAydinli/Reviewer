from .service import create_notification
from app.email.email_service import send_email
import sys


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
        # Also attempt to send an email notification when an email address is available
        user_email = user_email or data.get("user_email")
        if user_email:
            from app.config import get_settings
            settings = get_settings()
            base_url = settings.FRONTEND_BASE_URL.rstrip('/')
            dashboard_url = f"{base_url}/dashboard/lab/attendee"
            
            reviewer_name = data.get("reviewer_name", "Researcher")
            deadline = data.get("deadline", "TBD")
            paper_title = data.get("paper_title", "the paper")
            host_name = data.get("host_name", "Host")
            overleaf_link = data.get("overleaf_link") or data.get("overleaf_url") or ""

            print(f"[email-fanout] event=task_assigned user_id={user_id} recipient={user_email}", file=sys.stderr, flush=True)
            # Compose a clearer assignment email: include host, title, Overleaf link, and deadline
            body_lines = [
                f"Hello {reviewer_name},",
                "",
                f"You have been assigned as a reviewer for the paper:\n'{paper_title}'",
                f"Hosted by: {host_name}",
                "",
            ]

            if overleaf_link:
                body_lines.append(f"Overleaf: {overleaf_link}")

            body_lines.extend([
                f"Deadline: {deadline}",
                "",
                "Please log in to your dashboard to accept or decline this assignment:",
                dashboard_url,
                "",
                "Best regards,",
                "Lab Management System",
            ])

            send_email(
                to=user_email,
                subject=f"Review Assignment: {paper_title}",
                message="\n".join(body_lines),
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
        # Log and send deadline reminder email when address available
        recipient = user_email or data.get("user_email")
        if recipient:
            print(f"[email-fanout] event=deadline user_id={user_id} recipient={recipient}", file=sys.stderr, flush=True)
            send_email(
                to=recipient,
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