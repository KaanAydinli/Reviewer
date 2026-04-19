import base64
import json
import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.config import get_settings

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def auth_cookie(user_id: str, selected_lab_id: str = None) -> dict:
    settings = get_settings()
    payload = {"user_id": user_id, "selected_lab_id": selected_lab_id}
    enc = base64.urlsafe_b64encode(json.dumps(payload).encode()).decode()
    return {settings.LAB_SESSION_COOKIE: enc}

def create_client(user_id: str, selected_lab_id: str = None) -> TestClient:
    c = TestClient(app)
    cookies = auth_cookie(user_id, selected_lab_id)
    for k, v in cookies.items():
        c.cookies.set(k, v)
    return c

# ---------------------------------------------------------------------------
# Comprehensive Lab Tests
# ---------------------------------------------------------------------------

def test_full_lab_lifecycle(client):
    """
    Actual Data Scenario:
    1. Host creates a lab.
    2. Two attendees join.
    3. Verify member_count is 3.
    4. Host renames the lab.
    5. Host regenerates invite code.
    6. Verify attendee cannot see invite code.
    """
    settings = get_settings()
    # 1. Host creates
    host = create_client("host-1")
    resp = host.post("/labs/create", json={"name": "Science Foundation"})
    assert resp.status_code == 200
    lab_id = resp.json()["lab"]["id"]
    invite_code = resp.json()["lab"]["invite_code"]

    # 2. Attendees join
    att1 = create_client("att-1")
    att2 = create_client("att-2")
    
    j1 = att1.post("/labs/join", json={"invite_code": invite_code})
    j2 = att2.post("/labs/join", json={"invite_code": invite_code})
    assert j1.status_code == 200
    assert j2.status_code == 200

    # 3. Verify counts
    curr = att1.get("/labs/current")
    assert curr.status_code == 200
    assert curr.json()["member_count"] == 3
    assert curr.json()["paper_count"] == 0
    assert curr.json()["active_projects"] == 0
    assert len(curr.json()["members"]) == 3

    # 4. Rename
    rename_resp = host.patch("/labs/settings", json={"name": "Global Research Hub"})
    assert rename_resp.status_code == 200
    assert rename_resp.json()["lab"]["name"] == "Global Research Hub"

    # 5. Regenerate Code
    old_code = invite_code
    regen = host.post("/labs/settings/invite-code")
    new_code = regen.json()["invite_code"]
    assert new_code != old_code

    # 6. Privacy - Attendee check
    curr_att = att2.get("/labs/current")
    assert "invite_code" not in curr_att.json()["lab"]

def test_lab_name_uniqueness(client):
    """Verify that multiple labs with same name (ignoring case) can't exist."""
    h1 = create_client("u1")
    h1.post("/labs/create", json={"name": "Unique Lab"})
    
    h2 = create_client("u2")
    resp = h2.post("/labs/create", json={"name": "UNIQUE LAB"})
    assert resp.status_code == 400
    assert "already exists" in resp.json()["detail"]

def test_attendee_switch_validation(client):
    """Edge case: switching to a lab you are NOT a member of."""
    # Lab 1
    h1 = create_client("h1")
    l1 = h1.post("/labs/create", json={"name": "Lab 1"}).json()["lab"]["id"]
    
    # Lab 2
    h2 = create_client("h2")
    l2 = h2.post("/labs/create", json={"name": "Lab 2"}).json()["lab"]["id"]
    
    # Attendee joins Lab 1
    att = create_client("att")
    att.post("/labs/join", json={"invite_code": h1.get("/labs/invite-link").json()["invite_code"]})
    
    # Try to switch to Lab 2 (not a member)
    switch_resp = att.post("/labs/switch", json={"selected_lab_id": l2})
    assert switch_resp.status_code == 404
    assert "Selected lab not found" in switch_resp.json()["detail"]

def test_remove_host_fails(client):
    """Edge case: Host tries to remove themselves through the remove-member endpoint."""
    h = create_client("the-host")
    l = h.post("/labs/create", json={"name": "Self Removal Test"}).json()["lab"]
    
    resp = h.post("/labs/settings/remove-member", json={"attendee_user_id": "the-host"})
    # It should not remove the host (usually returns 404 or just ignores if looking for attendees only)
    # The service code: memberships.user_id = ?
    # Host is NOT in memberships table, so it should return 404.
    assert resp.status_code == 404

def test_join_lab_already_as_host(client):
    """A user who is already a host cannot join another lab as attendee."""
    h = create_client("h1")
    h.post("/labs/create", json={"name": "Host Lab"})
    
    other_h = create_client("h2")
    other_l = other_h.post("/labs/create", json={"name": "Another Lab"}).json()["lab"]
    
    resp = h.post("/labs/join", json={"invite_code": other_l["invite_code"]})
    assert resp.status_code == 403
    assert "Hosts cannot join other labs" in resp.json()["detail"]

def test_stats_consistency_after_member_removal(client):
    """Verify member_count updates when host removes a member."""
    h = create_client("h")
    l = h.post("/labs/create", json={"name": "Removal Team"}).json()["lab"]
    
    att = create_client("a1")
    att.post("/labs/join", json={"invite_code": l["invite_code"]})
    
    # Initial count: 2 (host + a1)
    assert h.get("/labs/current").json()["member_count"] == 2
    
    # Remove
    h.post("/labs/settings/remove-member", json={"attendee_user_id": "a1"})
    
    # Post removal: 1 (only host)
    curr = h.get("/labs/current").json()
    assert curr["member_count"] == 1
    assert len(curr["members"]) == 1
    assert curr["members"][0]["user_id"] == "h"
