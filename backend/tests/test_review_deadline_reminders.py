from datetime import date, datetime
from zoneinfo import ZoneInfo

from app.papers import reviewer_deadline_reminders as reminders


ISTANBUL_TZ = ZoneInfo("Europe/Istanbul")


def _reviewer_row(
    reviewer_id: str,
    user_id: str,
    title: str,
    deadline: date,
) -> dict:
    return {
        "id": reviewer_id,
        "paper_id": f"paper-{reviewer_id}",
        "user_id": user_id,
        "deadline": deadline,
        "status": "PENDING",
        "round": 1,
        "completed_at": None,
        "papers": {
            "id": f"paper-{reviewer_id}",
            "lab_id": "lab-1",
            "title": title,
            "round": 1,
            "overleaf_url": f"https://www.overleaf.com/project/{reviewer_id}",
        },
        "users": {
            "id": user_id,
            "email": f"{user_id}@example.com",
            "display_name": user_id,
        },
    }


def test_send_due_review_deadline_reminders_sends_all_four_phases(monkeypatch):
    monkeypatch.setenv("REVIEW_DEADLINE_REMINDER_SEND_TIME", "09:00")
    monkeypatch.setenv("REVIEW_DEADLINE_OVERDUE_SEND_TIME", "01:00")
    now = datetime(2026, 5, 3, 10, 0, tzinfo=ISTANBUL_TZ)
    captured = []

    monkeypatch.setattr(
        reminders.repository,
        "list_reviewers_with_deadlines",
        lambda: [
            _reviewer_row("rev-five", "reviewer-five", "Paper Five", date(2026, 5, 8)),
            _reviewer_row("rev-one", "reviewer-one", "Paper One", date(2026, 5, 4)),
            _reviewer_row("rev-today", "reviewer-today", "Paper Today", date(2026, 5, 3)),
            _reviewer_row("rev-overdue", "reviewer-overdue", "Paper Overdue", date(2026, 5, 2)),
        ],
    )
    monkeypatch.setattr(
        reminders.repository,
        "claim_review_deadline_reminder",
        lambda reviewer_id, paper_id, reminder_kind, deadline, scheduled_for_iso: True,
    )
    monkeypatch.setattr(
        reminders.repository,
        "release_review_deadline_reminder",
        lambda reviewer_id, reminder_kind, deadline: None,
    )
    monkeypatch.setattr(
        reminders.repository,
        "get_lab",
        lambda lab_id: {"host_display_name": "Kaan"},
    )
    monkeypatch.setattr(reminders.repository, "get_paper", lambda paper_id: {})
    monkeypatch.setattr(reminders.repository, "get_meta", lambda paper_id: {})
    monkeypatch.setattr(
        reminders.notifications,
        "notify",
        lambda user_id, **kwargs: captured.append({"user_id": user_id, **kwargs}),
    )

    result = reminders.send_due_review_deadline_reminders(now=now)

    assert result == {"sent": 4, "skipped": 0, "failed": 0}
    assert [item["type_"] for item in captured] == [
        "deadline",
        "deadline",
        "deadline",
        "overdue",
    ]
    assert [item["subject"] for item in captured] == [
        "5 days left to finish review for 'Paper Five'",
        "1 day left to finish review for 'Paper One'",
        "Due today to finish review for 'Paper Today'",
        "Overdue to finish review for 'Paper Overdue'",
    ]

    for item in captured:
        assert "Overleaf:" not in item["message"]
        assert "Dashboard:" not in item["message"]
        assert "Hosted by: Kaan" in item["message"]
        assert "Deadline:" in item["message"]
        assert "Overleaf:" in item["email_message"]
        assert "Dashboard:" in item["email_message"]


def test_send_due_review_deadline_reminders_skips_already_claimed(monkeypatch):
    monkeypatch.setenv("REVIEW_DEADLINE_REMINDER_SEND_TIME", "09:00")
    monkeypatch.setenv("REVIEW_DEADLINE_OVERDUE_SEND_TIME", "01:00")
    now = datetime(2026, 5, 3, 10, 0, tzinfo=ISTANBUL_TZ)

    monkeypatch.setattr(
        reminders.repository,
        "list_reviewers_with_deadlines",
        lambda: [_reviewer_row("rev-five", "reviewer-five", "Paper Five", date(2026, 5, 8))],
    )
    monkeypatch.setattr(
        reminders.repository,
        "claim_review_deadline_reminder",
        lambda reviewer_id, paper_id, reminder_kind, deadline, scheduled_for_iso: False,
    )
    monkeypatch.setattr(
        reminders.repository,
        "get_lab",
        lambda lab_id: {"host_display_name": "Kaan"},
    )
    monkeypatch.setattr(reminders.repository, "get_paper", lambda paper_id: {})
    monkeypatch.setattr(reminders.repository, "get_meta", lambda paper_id: {})
    monkeypatch.setattr(
        reminders.notifications,
        "notify",
        lambda user_id, **kwargs: (_ for _ in ()).throw(AssertionError("should not send")),
    )

    result = reminders.send_due_review_deadline_reminders(now=now)

    assert result == {"sent": 0, "skipped": 1, "failed": 0}


def test_reminder_specs_due_uses_env_override_for_istanbul_send_time(monkeypatch):
    monkeypatch.setenv("REVIEW_DEADLINE_REMINDER_SEND_TIME", "19:35")

    deadline = date(2026, 5, 8)
    before_send = datetime(2026, 5, 3, 19, 34, tzinfo=ISTANBUL_TZ)
    at_send = datetime(2026, 5, 3, 19, 35, tzinfo=ISTANBUL_TZ)

    due_before = reminders._reminder_specs_due(deadline, before_send)
    due_at = reminders._reminder_specs_due(deadline, at_send)

    assert due_before == []
    assert [spec.kind for spec, _ in due_at] == ["five_day"]
    assert due_at[0][1] == datetime(2026, 5, 3, 19, 35, tzinfo=ISTANBUL_TZ)
