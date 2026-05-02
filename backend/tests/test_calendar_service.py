from __future__ import annotations

from types import SimpleNamespace
from datetime import datetime, timezone

import pytest
from fastapi import HTTPException


class _FakeQuery:
    def __init__(self, rows):
        self._rows = list(rows)

    def select(self, *_args, **_kwargs):
        return self

    def eq(self, column, value):
        self._rows = [row for row in self._rows if row.get(column) == value]
        return self

    def in_(self, column, values):
        allowed = set(values)
        self._rows = [row for row in self._rows if row.get(column) in allowed]
        return self

    def execute(self):
        return SimpleNamespace(data=self._rows)


class _FakeSupabase:
    def __init__(self, tables):
        self._tables = tables

    def table(self, name):
        return _FakeQuery(self._tables.get(name, []))


def test_custom_calendar_events_are_private_to_creator(monkeypatch):
    from app.papers import calendar_service

    monkeypatch.setattr(
        calendar_service,
        "supabase",
        _FakeSupabase(
            {
                "papers": [],
                "lab_calendar_events": [
                    {
                        "id": "event-own",
                        "lab_id": "lab-1",
                        "created_by": "user-1",
                        "title": "Mine",
                        "date": "2026-05-03",
                        "type": "meeting",
                        "color": "#22c55e",
                    },
                    {
                        "id": "event-other-user",
                        "lab_id": "lab-1",
                        "created_by": "user-2",
                        "title": "Someone else",
                        "date": "2026-05-03",
                        "type": "meeting",
                        "color": "#22c55e",
                    },
                    {
                        "id": "event-other-lab",
                        "lab_id": "lab-2",
                        "created_by": "user-1",
                        "title": "Wrong lab",
                        "date": "2026-05-03",
                        "type": "meeting",
                        "color": "#22c55e",
                    },
                ],
            }
        ),
    )
    monkeypatch.setattr(calendar_service, "_exec", lambda factory: factory().execute())

    events = calendar_service.get_calendar_events(
        lab_id="lab-1",
        user_id="user-1",
        role="host",
    )

    assert [event["id"] for event in events] == ["event-own"]


def test_calendar_route_passes_current_user_for_host(monkeypatch):
    from app.auth.auth_model import User
    from app.papers import calendar_routes

    calls = {}

    monkeypatch.setattr(calendar_routes, "_is_host", lambda lab_id, user_id: True)
    monkeypatch.setattr(
        calendar_routes.calendar_service,
        "get_calendar_events",
        lambda **kwargs: calls.setdefault("kwargs", kwargs) or [],
    )

    current_user = User(
        id="host-1",
        email="host@example.com",
        password_hash="hash",
        created_at=datetime.now(timezone.utc),
    )

    calendar_routes.get_calendar(lab_id="lab-1", current_user=current_user)

    assert calls["kwargs"] == {
        "lab_id": "lab-1",
        "user_id": "host-1",
        "role": "host",
    }


def test_custom_calendar_events_can_only_be_mutated_by_creator(monkeypatch):
    from app.papers import calendar_routes

    monkeypatch.setattr(
        calendar_routes,
        "supabase",
        _FakeSupabase(
            {
                "lab_calendar_events": [
                    {
                        "id": "event-other-user",
                        "lab_id": "lab-1",
                        "created_by": "user-2",
                    },
                ],
            }
        ),
    )
    monkeypatch.setattr(calendar_routes, "_exec", lambda factory: factory().execute())
    monkeypatch.setattr(calendar_routes, "_is_host", lambda lab_id, user_id: True)

    with pytest.raises(HTTPException) as exc_info:
        calendar_routes._authorize_event("event-other-user", "host-1")

    assert exc_info.value.status_code == 403
