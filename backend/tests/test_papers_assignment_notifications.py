from datetime import date, timedelta
from types import SimpleNamespace

from app.papers import service
from app.papers.enums import ActorRole, PaperStatus
import app.db.auth_repository as auth_repository


def _host():
    return SimpleNamespace(
        id="host-1",
        display_name="Kaan",
        email="kaan@example.com",
    )


def test_assign_reviewers_keeps_overleaf_link_only_in_email(monkeypatch):
    paper = {
        "id": "paper-1",
        "lab_id": "lab-1",
        "title": "Article Title Goes Here",
        "status": PaperStatus.WAITING_FOR_REVIEW.value,
        "round": 1,
        "overleaf_url": "https://www.overleaf.com/project/000000000000000000000002",
    }
    captured = {}
    deadline = date.today() + timedelta(days=7)

    monkeypatch.setattr(service, "_load_paper_or_404", lambda paper_id: paper)
    monkeypatch.setattr(service, "_resolve_role", lambda current_paper, actor: ActorRole.HOST)
    monkeypatch.setattr(
        service.repository,
        "get_lab",
        lambda lab_id: {"host_id": "host-1", "host_display_name": "Kaan"},
    )
    monkeypatch.setattr(
        auth_repository,
        "get_user_by_id",
        lambda user_id: SimpleNamespace(display_name="Kaan", email="kaan@example.com"),
    )
    monkeypatch.setattr(service.repository, "list_paper_author_ids", lambda paper_id: [])
    monkeypatch.setattr(
        service.repository,
        "list_paper_reviewers",
        lambda paper_id, round_: [
            {
                "deadline": deadline.isoformat(),
                "status": "PENDING",
            }
        ],
    )
    monkeypatch.setattr(service.repository, "get_meta", lambda paper_id: {})
    monkeypatch.setattr(
        service.repository,
        "insert_paper_reviewers",
        lambda paper_id, user_ids, deadline, round_: None,
    )
    monkeypatch.setattr(
        service.repository,
        "update_meta",
        lambda paper_id, **kwargs: None,
    )
    monkeypatch.setattr(
        service.repository,
        "transition_paper_status",
        lambda paper_id, old_status, new_status: None,
    )
    monkeypatch.setattr(service.repository, "get_paper", lambda paper_id: paper)
    monkeypatch.setattr(service, "_build_paper", lambda paper_row: paper_row)
    monkeypatch.setattr(
        service.notifications,
        "notify_many",
        lambda user_ids, **kwargs: captured.update({"user_ids": user_ids, **kwargs}),
    )
    monkeypatch.setattr(service.activity, "log", lambda **kwargs: None)

    service.assign_reviewers(
        "paper-1",
        _host(),
        user_ids=["reviewer-1"],
        deadline=deadline,
    )

    assert captured["user_ids"] == ["reviewer-1"]
    assert captured["message"] == "You have been assigned as a reviewer for 'Article Title Goes Here'."
    assert captured["email_message"] == (
        "You have been assigned to review 'Article Title Goes Here'.\n\n"
        "Paper: Article Title Goes Here\n"
        "Hosted by: Kaan\n"
        f"Round: 1\n"
        f"Review deadline: {deadline.isoformat()}\n"
        "Overleaf: https://www.overleaf.com/project/000000000000000000000002\n"
        "Dashboard: http://localhost:3000/dashboard/lab/attendee\n\n"
        "Please review the paper in Overleaf and submit your feedback before the review deadline."
    )
