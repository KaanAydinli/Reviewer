from types import SimpleNamespace

from app.papers import service
from app.papers.enums import ActorRole


def _host():
    return SimpleNamespace(
        id="host-1",
        display_name="Kaan Host",
        email="kaan@example.com",
    )


def _paper():
    return {
        "id": "paper-1",
        "lab_id": "lab-1",
        "title": "Vision Paper",
        "round": 2,
        "tag": "ml_systems",
        "paper_type": "full_paper",
        "overleaf_url": "https://www.overleaf.com/project/abc123",
    }


def test_delete_paper_notifies_authors_and_reviewers_with_role_specific_email(monkeypatch):
    paper = _paper()
    notifications = []

    monkeypatch.setattr(service, "_load_paper_or_404", lambda paper_id: paper)
    monkeypatch.setattr(service, "_resolve_role", lambda current_paper, actor: ActorRole.HOST)
    monkeypatch.setattr(service.repository, "list_paper_author_ids", lambda paper_id: {"author-1", "shared-user"})
    monkeypatch.setattr(
        service.repository,
        "list_paper_reviewers",
        lambda paper_id: [
            {"user_id": "reviewer-1"},
            {"user_id": "shared-user"},
        ],
    )
    monkeypatch.setattr(service.repository, "get_meta", lambda paper_id: {"venue": "NeurIPS"})
    monkeypatch.setattr(
        service.repository,
        "get_lab",
        lambda lab_id: {"host_display_name": "Kaan Host", "name": "Vision Lab"},
    )
    monkeypatch.setattr(service.repository, "hard_delete_paper", lambda paper_id: None)
    monkeypatch.setattr(
        service.notifications,
        "notify_many",
        lambda user_ids, **kwargs: notifications.append({"user_ids": user_ids, **kwargs}),
    )

    service.delete_paper("paper-1", _host())

    assert len(notifications) == 2

    author_notification = notifications[0]
    reviewer_notification = notifications[1]

    assert set(author_notification["user_ids"]) == {"author-1", "shared-user"}
    assert author_notification["type_"] == "paper_deleted"
    assert author_notification["subject"] == "Paper deleted: Vision Paper"
    assert "A paper you authored, 'Vision Paper', was permanently deleted from your lab." in author_notification["email_message"]
    assert "Dashboard: http://localhost:3000/dashboard/papers" in author_notification["email_message"]
    assert "This paper and its archived history are no longer available in Team13." in author_notification["email_message"]

    assert reviewer_notification["user_ids"] == ["reviewer-1"]
    assert reviewer_notification["type_"] == "paper_deleted"
    assert reviewer_notification["subject"] == "Paper deleted: Vision Paper"
    assert "A paper you reviewed, 'Vision Paper', was permanently deleted from your lab." in reviewer_notification["email_message"]
    assert "Dashboard: http://localhost:3000/dashboard/lab/attendee" in reviewer_notification["email_message"]
    assert "This paper and its archived history are no longer available in Team13." in reviewer_notification["email_message"]


def test_archive_paper_notifies_authors_and_reviewers_with_archive_content(monkeypatch):
    paper = _paper()
    notifications = []
    archive_calls = []

    monkeypatch.setattr(service, "_load_paper_or_404", lambda paper_id: paper)
    monkeypatch.setattr(service, "_resolve_role", lambda current_paper, actor: ActorRole.HOST)
    monkeypatch.setattr(service.repository, "list_paper_author_ids", lambda paper_id: {"author-1"})
    monkeypatch.setattr(
        service.repository,
        "list_paper_reviewers",
        lambda paper_id: [{"user_id": "reviewer-1"}],
    )
    monkeypatch.setattr(service.repository, "get_meta", lambda paper_id: {"venue": "NeurIPS"})
    monkeypatch.setattr(
        service.repository,
        "get_lab",
        lambda lab_id: {"host_display_name": "Kaan Host", "name": "Vision Lab"},
    )
    monkeypatch.setattr(
        service.repository,
        "archive_paper",
        lambda paper_id, deleted_by: archive_calls.append((paper_id, deleted_by)),
    )
    monkeypatch.setattr(
        service.notifications,
        "notify_many",
        lambda user_ids, **kwargs: notifications.append({"user_ids": user_ids, **kwargs}),
    )
    monkeypatch.setattr(service.activity, "log", lambda **kwargs: None)

    service.archive_paper("paper-1", _host())

    assert archive_calls == [("paper-1", "host-1")]
    assert len(notifications) == 2

    author_notification = notifications[0]
    reviewer_notification = notifications[1]

    assert author_notification["user_ids"] == ["author-1"]
    assert author_notification["type_"] == "paper_archived"
    assert "A paper you authored, 'Vision Paper', was archived in your lab." in author_notification["email_message"]
    assert "Dashboard: http://localhost:3000/dashboard/papers" in author_notification["email_message"]
    assert "This paper has been removed from active workflows, but its history is preserved." in author_notification["email_message"]

    assert reviewer_notification["user_ids"] == ["reviewer-1"]
    assert reviewer_notification["type_"] == "paper_archived"
    assert "A paper you reviewed, 'Vision Paper', was archived in your lab." in reviewer_notification["email_message"]
    assert "Dashboard: http://localhost:3000/dashboard/lab/attendee" in reviewer_notification["email_message"]
    assert "This paper has been removed from active workflows, but its history is preserved." in reviewer_notification["email_message"]
