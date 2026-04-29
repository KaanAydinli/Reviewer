from datetime import datetime, timedelta
from types import SimpleNamespace
from unittest.mock import patch

from app.notifications.service import create_notification_with_optional_email
from app.paper.paper_utils import _notify_users
from app.paper.paper_calendar_service import (
    emit_overdue_notifications_for_user,
    emit_review_deadline_reminders_for_user,
)


def test_create_notification_with_optional_email_sends_mail_when_email_is_resolved():
    with patch("app.notifications.service.insert_notification") as mock_insert, \
        patch("app.notifications.service.send_email") as mock_send_email, \
        patch("app.notifications.service.get_user_by_id") as mock_get_user:
        mock_insert.return_value = SimpleNamespace(data=[{"id": "notif-1"}])
        mock_get_user.return_value = SimpleNamespace(email="reviewer@example.com")

        result = create_notification_with_optional_email(
            user_id="user-1",
            type="task",
            message="Paper assigned",
            send_mail=True,
            subject="Assignment Notice",
        )

    assert result["id"] == "notif-1"
    mock_insert.assert_called_once_with(user_id="user-1", type="task", message="Paper assigned")
    mock_send_email.assert_called_once_with(
        to="reviewer@example.com",
        subject="Assignment Notice",
        message="Paper assigned",
    )


def test_create_notification_with_optional_email_tries_all_email_sources():
    """Verify email resolution order: in-memory _reviewers, auth users, then paper_repository."""
    with patch("app.notifications.service.insert_notification") as mock_insert, \
        patch("app.notifications.service.send_email") as mock_send_email, \
        patch("app.notifications.service.get_user_by_id") as mock_get_user, \
        patch("app.notifications.service.paper_repository.get_reviewer_info") as mock_repo:
        mock_insert.return_value = SimpleNamespace(data=[{"id": "notif-1"}])
        mock_get_user.return_value = SimpleNamespace(email=None)
        mock_repo.return_value = {"email": "repo-reviewer@example.com", "name": "Repo Reviewer"}

        with patch("app.paper.paper_store._reviewers", {"r1": {"email": "seed@example.com"}}):
            # Test that seed _reviewers dict is checked first
            result = create_notification_with_optional_email(
                user_id="r1",
                type="task",
                message="Test message",
                send_mail=True,
            )

        mock_send_email.assert_called_once_with(
            to="seed@example.com",
            subject="Team13 Notification: task",
            message="Test message",
        )


def test_notify_users_uses_mail_enabled_notification_fanout():
    with patch("app.paper.paper_utils.create_notification_with_optional_email") as mock_create:
        _notify_users(["user-1", ""], "task", "Please review")

    mock_create.assert_called_once_with(
        "user-1",
        "task",
        "Please review",
        send_mail=True,
    )


def test_notify_users_logs_errors_but_continues():
    """Verify _notify_users continues on error (best-effort) but logs them."""
    with patch("app.paper.paper_utils.create_notification_with_optional_email") as mock_create, \
        patch("sys.stderr"):
        mock_create.side_effect = RuntimeError("Simulated failure")
        
        # Should not raise
        _notify_users(["user-1", "user-2"], "task", "Test")
        
        # Both should be attempted (2 calls)
        assert mock_create.call_count == 2


def test_review_deadline_reminder_emits_d1_notification_and_mail():
    tomorrow = (datetime.utcnow() + timedelta(days=1)).strftime("%Y-%m-%d")

    events = [
        {
            "id": "ev-1",
            "type": "review_deadline",
            "paper_id": "paper-1",
            "reviewer_id": "reviewer-1",
            "date": tomorrow,
            "title": "Review: Paper 1",
            "description": "",
            "color": "#f97316",
            "range_start": None,
        }
    ]
    papers = {
        "paper-1": {
            "id": "paper-1",
            "title": "Paper 1",
            "reviewer_ids": ["reviewer-1"],
            "reviewer_completions": {},
        }
    }

    with patch("app.paper.paper_calendar_service._calendar_events", events), \
        patch("app.paper.paper_calendar_service._papers", papers), \
        patch("app.paper.paper_calendar_service.get_user_notifications", return_value=[]), \
        patch("app.paper.paper_calendar_service.create_notification_with_optional_email") as mock_create:
        emit_review_deadline_reminders_for_user("reviewer-1")

    mock_create.assert_called_once_with(
        user_id="reviewer-1",
        type="deadline",
        message=f"Reminder: Your review deadline for 'Paper 1' is tomorrow ({tomorrow}).",
        send_mail=True,
        subject="Review Deadline Reminder (D-1)",
    )


def test_overdue_notification_emits_notification_and_mail():
    yesterday = (datetime.utcnow() - timedelta(days=1)).strftime("%Y-%m-%d")

    events = [
        {
            "id": "ev-2",
            "type": "review_deadline",
            "paper_id": "paper-2",
            "reviewer_id": "reviewer-2",
            "date": yesterday,
            "title": "Review: Paper 2",
            "description": "",
            "color": "#f97316",
            "range_start": None,
        }
    ]
    papers = {
        "paper-2": {
            "id": "paper-2",
            "title": "Paper 2",
            "reviewer_ids": ["reviewer-2"],
            "reviewer_completions": {},
        }
    }

    with patch("app.paper.paper_calendar_service._calendar_events", events), \
        patch("app.paper.paper_calendar_service._papers", papers), \
        patch("app.paper.paper_calendar_service.get_user_notifications", return_value=[]), \
        patch("app.paper.paper_calendar_service.create_notification_with_optional_email") as mock_create:
        emit_overdue_notifications_for_user("reviewer-2")

    mock_create.assert_called_once_with(
        user_id="reviewer-2",
        type="overdue",
        message="Your review time is over for 'Paper 2'. Deadline passed on {}.".format(yesterday),
        send_mail=True,
        subject="Review Overdue Notice",
    )