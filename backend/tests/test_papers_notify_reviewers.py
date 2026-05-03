from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app.papers import service
from app.papers.enums import ActorRole, ReviewerStatus


def _author():
    return SimpleNamespace(
        id="author-1",
        display_name="Aylin Author",
        email="aylin@example.com",
    )


def test_notify_reviewers_excludes_declined_and_builds_overleaf_reminder(monkeypatch):
    paper = {
        "id": "paper-1",
        "lab_id": "lab-1",
        "round": 2,
        "title": "Vision Paper",
        "overleaf_url": "https://www.overleaf.com/project/abc123",
    }
    notified = {}
    activity_log = {}

    monkeypatch.setattr(service, "_load_paper_or_404", lambda paper_id: paper)
    monkeypatch.setattr(service, "_resolve_role", lambda current_paper, actor: ActorRole.AUTHOR)
    monkeypatch.setattr(
        service.repository,
        "list_paper_reviewers",
        lambda paper_id, round_: [
            {"user_id": "reviewer-pending", "status": ReviewerStatus.PENDING.value},
            {"user_id": "reviewer-completed", "status": ReviewerStatus.COMPLETED.value},
            {"user_id": "reviewer-declined", "status": ReviewerStatus.DECLINED.value},
        ],
    )
    monkeypatch.setattr(service.repository, "get_meta", lambda paper_id: {})
    monkeypatch.setattr(service.repository, "get_lab", lambda lab_id: None)
    monkeypatch.setattr(
        service.notifications,
        "notify_many",
        lambda user_ids, **kwargs: notified.update({"user_ids": user_ids, **kwargs}),
    )
    monkeypatch.setattr(
        service.activity,
        "log",
        lambda **kwargs: activity_log.update(kwargs),
    )

    service.notify_reviewers(
        "paper-1",
        _author(),
        user_ids=[],
        message="I replied below your latest comment.",
    )

    assert set(notified["user_ids"]) == {"reviewer-pending", "reviewer-completed"}
    assert notified["type_"] == "author_message"
    assert notified["subject"] == "Please check Overleaf for updates on 'Vision Paper'"
    assert notified["send_mail"] is True
    assert "Aylin Author asked you to check the Overleaf discussion for 'Vision Paper'." in notified["message"]
    assert "There may be a new author follow-up or question on your review comments." in notified["message"]
    assert "Overleaf: https://www.overleaf.com/project/abc123" in notified["message"]
    assert "Author note:\nI replied below your latest comment." in notified["message"]

    assert activity_log["event_type"] == "author.notified_reviewers"
    assert set(activity_log["payload"]["target_user_ids"]) == {
        "reviewer-pending",
        "reviewer-completed",
    }
    assert activity_log["payload"]["custom_message"] is True


def test_notify_reviewers_rejects_when_only_declined_reviewers_match(monkeypatch):
    paper = {
        "id": "paper-1",
        "lab_id": "lab-1",
        "round": 1,
        "title": "Vision Paper",
    }

    monkeypatch.setattr(service, "_load_paper_or_404", lambda paper_id: paper)
    monkeypatch.setattr(service, "_resolve_role", lambda current_paper, actor: ActorRole.AUTHOR)
    monkeypatch.setattr(
        service.repository,
        "list_paper_reviewers",
        lambda paper_id, round_: [
            {"user_id": "reviewer-declined", "status": ReviewerStatus.DECLINED.value},
        ],
    )

    with pytest.raises(HTTPException) as exc:
        service.notify_reviewers(
            "paper-1",
            _author(),
            user_ids=[],
            message=None,
        )

    assert exc.value.status_code == 400
    assert exc.value.detail == "No matching reviewers to notify"
