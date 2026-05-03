from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app.papers import service
from app.papers.enums import ActorRole, ReviewerStatus


def _host():
    return SimpleNamespace(
        id="host-1",
        display_name="Host User",
        email="host@example.com",
    )


def test_list_author_candidates_excludes_host_existing_authors_and_active_reviewers(monkeypatch):
    paper = {
        "id": "paper-1",
        "lab_id": "lab-1",
        "round": 2,
    }

    monkeypatch.setattr(service, "_load_paper_or_404", lambda paper_id: paper)
    monkeypatch.setattr(service, "_resolve_role", lambda current_paper, actor: ActorRole.HOST)
    monkeypatch.setattr(service.repository, "get_lab", lambda lab_id: {"host_id": "host-1"})
    monkeypatch.setattr(
        service.repository,
        "list_paper_author_ids",
        lambda paper_id: {"author-1"},
    )
    monkeypatch.setattr(
        service.repository,
        "list_paper_reviewers",
        lambda paper_id, round_: [
            {"user_id": "00000000-0000-0000-0000-000000000021", "status": ReviewerStatus.PENDING.value},
            {"user_id": "00000000-0000-0000-0000-000000000022", "status": ReviewerStatus.COMPLETED.value},
        ],
    )
    monkeypatch.setattr(
        service.repository,
        "list_lab_user_ids",
        lambda lab_id: [
            "host-1",
            "author-1",
            "00000000-0000-0000-0000-000000000021",
            "00000000-0000-0000-0000-000000000022",
            "00000000-0000-0000-0000-000000000023",
        ],
    )
    monkeypatch.setattr(
        service.repository,
        "list_users",
        lambda user_ids: [
            {
                "id": "00000000-0000-0000-0000-000000000022",
                "display_name": "Done Reviewer",
                "email": "done@example.com",
            },
            {
                "id": "00000000-0000-0000-0000-000000000023",
                "display_name": "Member One",
                "email": "member@example.com",
            },
        ],
    )

    result = service.list_author_candidates("paper-1", _host())

    assert [str(user.id) for user in result] == [
        "00000000-0000-0000-0000-000000000022",
        "00000000-0000-0000-0000-000000000023",
    ]


def test_add_authors_notifies_and_logs(monkeypatch):
    paper = {
        "id": "paper-1",
        "lab_id": "lab-1",
        "round": 1,
        "title": "Vision Paper",
    }
    inserted = {}
    notified = {}
    activity_log = {}

    monkeypatch.setattr(service, "_load_paper_or_404", lambda paper_id: paper)
    monkeypatch.setattr(service, "_resolve_role", lambda current_paper, actor: ActorRole.HOST)
    monkeypatch.setattr(service.repository, "get_lab", lambda lab_id: {"host_id": "host-1"})
    monkeypatch.setattr(service.repository, "list_lab_user_ids", lambda lab_id: ["host-1", "member-1", "member-2"])
    monkeypatch.setattr(service.repository, "list_paper_author_ids", lambda paper_id: {"member-2"})
    monkeypatch.setattr(service.repository, "list_paper_reviewers", lambda paper_id, round_: [])
    monkeypatch.setattr(
        service.repository,
        "insert_paper_authors",
        lambda paper_id, user_ids: inserted.update({"paper_id": paper_id, "user_ids": list(user_ids)}),
    )
    monkeypatch.setattr(
        service.notifications,
        "notify_many",
        lambda user_ids, **kwargs: notified.update({"user_ids": list(user_ids), **kwargs}),
    )
    monkeypatch.setattr(
        service.activity,
        "log",
        lambda **kwargs: activity_log.update(kwargs),
    )
    monkeypatch.setattr(service, "_build_paper", lambda current_paper: current_paper)
    monkeypatch.setattr(
        service.repository,
        "get_paper",
        lambda paper_id: {"id": paper_id, "lab_id": "lab-1", "round": 1, "title": "Vision Paper"},
    )

    result = service.add_authors("paper-1", _host(), user_ids=["member-1", "member-2"])

    assert inserted == {"paper_id": "paper-1", "user_ids": ["member-1"]}
    assert notified["user_ids"] == ["member-1"]
    assert notified["type_"] == "author_added"
    assert notified["send_mail"] is True
    assert activity_log["event_type"] == "authors.added"
    assert activity_log["payload"] == {"user_ids": ["member-1"]}
    assert result["id"] == "paper-1"


def test_add_authors_rejects_active_reviewer(monkeypatch):
    paper = {
        "id": "paper-1",
        "lab_id": "lab-1",
        "round": 1,
    }

    monkeypatch.setattr(service, "_load_paper_or_404", lambda paper_id: paper)
    monkeypatch.setattr(service, "_resolve_role", lambda current_paper, actor: ActorRole.HOST)
    monkeypatch.setattr(service.repository, "get_lab", lambda lab_id: {"host_id": "host-1"})
    monkeypatch.setattr(service.repository, "list_lab_user_ids", lambda lab_id: ["host-1", "reviewer-1"])
    monkeypatch.setattr(service.repository, "list_paper_author_ids", lambda paper_id: set())
    monkeypatch.setattr(
        service.repository,
        "list_paper_reviewers",
        lambda paper_id, round_: [
            {"user_id": "reviewer-1", "status": ReviewerStatus.PENDING.value},
        ],
    )

    with pytest.raises(HTTPException) as exc:
        service.add_authors("paper-1", _host(), user_ids=["reviewer-1"])

    assert exc.value.status_code == 409
    assert exc.value.detail == "Cannot add a user who is actively reviewing this paper as an author"
