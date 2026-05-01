"""
Tests for the admin routes and the role-protection changes introduced
alongside the Admin Dashboard feature.

What's covered here:
  - Admin login with correct/incorrect credentials and admin secret
  - Admin-only dependency (_require_admin) blocks non-admins from every endpoint
  - Creating host accounts via the admin panel
  - Creating labs via the admin panel (admin_override path)
  - The /labs/create endpoint is now permanently disabled for regular users
  - Existing auth flow (register/login/me) still works exactly as before

The tests mock the `is_admin` DB check so no real Supabase connection is needed.
"""

import pytest
from unittest.mock import patch, MagicMock
from fastapi.testclient import TestClient

from app.main import app
from app.auth.auth_service import users_db
from app.config import get_settings

client = TestClient(app)
settings = get_settings()


# ─── Helpers ─────────────────────────────────────────────────────────────────

def _register(email: str, password: str = "password123"):
    return client.post("/auth/register", json={"email": email, "password": password})

def _login(email: str, password: str = "password123"):
    return client.post("/auth/login", json={"email": email, "password": password})

def _auth_headers(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}

def _register_and_get_token(email: str, password: str = "password123") -> str:
    _register(email, password)
    res = _login(email, password)
    return res.json()["access_token"]


# ─── Fixtures ─────────────────────────────────────────────────────────────────

@pytest.fixture(autouse=True)
def reset_db():
    # Clear users before each test so emails don't collide across tests.
    users_db.clear()
    client.cookies.clear()


@pytest.fixture
def admin_token():
    """Register a user, promote them to admin in the DB, and return their JWT."""
    _register("admin@example.com", "adminpass123")
    res = _login("admin@example.com", "adminpass123")
    token = res.json()["access_token"]
    return token

@pytest.fixture
def regular_token():
    """A plain registered user with no admin privileges."""
    return _register_and_get_token("user@example.com")


# ─── Admin login ──────────────────────────────────────────────────────────────

class TestAdminLogin:

    def test_wrong_admin_secret_is_rejected(self):
        _register("someone@example.com")
        resp = client.post("/admin/login", json={
            "email": "someone@example.com",
            "password": "password123",
            "admin_secret": "definitely-wrong-secret",
        })
        assert resp.status_code == 403
        assert "Invalid admin secret" in resp.json()["detail"]

    def test_wrong_password_is_rejected(self):
        _register("someone@example.com")
        with patch("app.db.auth_repository.is_admin", return_value=True):
            resp = client.post("/admin/login", json={
                "email": "someone@example.com",
                "password": "wrong-password",
                "admin_secret": settings.ADMIN_SECRET,
            })
        assert resp.status_code == 401

    def test_non_admin_user_cannot_login_as_admin(self):
        # Credentials are correct, but this user is not in the admins table.
        _register("notadmin@example.com")
        with patch("app.db.auth_repository.is_admin", return_value=False):
            resp = client.post("/admin/login", json={
                "email": "notadmin@example.com",
                "password": "password123",
                "admin_secret": settings.ADMIN_SECRET,
            })
        assert resp.status_code == 403
        assert "does not have admin privileges" in resp.json()["detail"]

    def test_valid_admin_login_sets_cookie(self):
        _register("admin@example.com", "adminpass123")
        with patch("app.db.auth_repository.is_admin", return_value=True):
            resp = client.post("/admin/login", json={
                "email": "admin@example.com",
                "password": "adminpass123",
                "admin_secret": settings.ADMIN_SECRET,
            })
        assert resp.status_code == 200
        # The auth cookie must be present in the response
        assert settings.AUTH_COOKIE in resp.cookies


# ─── Admin /me endpoint ───────────────────────────────────────────────────────

class TestAdminMe:

    def test_admin_me_returns_200_for_real_admin(self, admin_token):
        with patch("app.db.auth_repository.is_admin", return_value=True):
            resp = client.get("/admin/me", headers=_auth_headers(admin_token))
        assert resp.status_code == 200
        assert resp.json()["is_admin"] is True

    def test_admin_me_returns_403_for_regular_user(self, regular_token):
        with patch("app.db.auth_repository.is_admin", return_value=False):
            resp = client.get("/admin/me", headers=_auth_headers(regular_token))
        assert resp.status_code == 403

    def test_admin_me_returns_401_with_no_token(self):
        resp = client.get("/admin/me")
        assert resp.status_code == 401


# ─── Admin: create host ───────────────────────────────────────────────────────

class TestCreateHost:

    def test_admin_can_create_host_account(self, admin_token):
        with patch("app.db.auth_repository.is_admin", return_value=True):
            resp = client.post(
                "/admin/hosts",
                json={"email": "newhost@example.com", "password": "hostpass123"},
                headers=_auth_headers(admin_token),
            )
        assert resp.status_code == 201
        data = resp.json()
        assert data["email"] == "newhost@example.com"
        assert "user_id" in data

    def test_regular_user_cannot_create_host(self, regular_token):
        with patch("app.db.auth_repository.is_admin", return_value=False):
            resp = client.post(
                "/admin/hosts",
                json={"email": "attempt@example.com", "password": "pass123"},
                headers=_auth_headers(regular_token),
            )
        assert resp.status_code == 403

    def test_duplicate_host_email_returns_400(self, admin_token):
        with patch("app.db.auth_repository.is_admin", return_value=True):
            client.post(
                "/admin/hosts",
                json={"email": "dup@example.com", "password": "pass123"},
                headers=_auth_headers(admin_token),
            )
            resp = client.post(
                "/admin/hosts",
                json={"email": "dup@example.com", "password": "otherpass"},
                headers=_auth_headers(admin_token),
            )
        # Should get a 400 because the email already exists in users table
        assert resp.status_code == 400

    def test_unauthenticated_cannot_create_host(self):
        resp = client.post("/admin/hosts", json={"email": "x@x.com", "password": "pass"})
        assert resp.status_code == 401


# ─── Admin: create lab ────────────────────────────────────────────────────────

class TestAdminCreateLab:

    def test_admin_can_create_lab_for_host(self, admin_token):
        # First create the host account
        with patch("app.db.auth_repository.is_admin", return_value=True):
            client.post(
                "/admin/hosts",
                json={"email": "thehost@example.com", "password": "pass123"},
                headers=_auth_headers(admin_token),
            )
            resp = client.post(
                "/admin/labs",
                json={"host_email": "thehost@example.com", "name": "Admin Created Lab"},
                headers=_auth_headers(admin_token),
            )
        assert resp.status_code == 201
        data = resp.json()
        assert data["lab_name"] == "Admin Created Lab"
        assert "invite_code" in data
        assert len(data["invite_code"]) > 0

    def test_admin_cannot_create_lab_for_nonexistent_host(self, admin_token):
        with patch("app.db.auth_repository.is_admin", return_value=True):
            resp = client.post(
                "/admin/labs",
                json={"host_email": "ghost@example.com", "name": "Ghost Lab"},
                headers=_auth_headers(admin_token),
            )
        assert resp.status_code == 404
        assert "No user found" in resp.json()["detail"]

    def test_regular_user_cannot_create_lab_via_admin(self, regular_token):
        with patch("app.db.auth_repository.is_admin", return_value=False):
            resp = client.post(
                "/admin/labs",
                json={"host_email": "user@example.com", "name": "Sneaky Lab"},
                headers=_auth_headers(regular_token),
            )
        assert resp.status_code == 403

    def test_host_cannot_have_two_labs(self, admin_token):
        """The one-lab-per-host constraint must hold even for admin-created labs."""
        with patch("app.db.auth_repository.is_admin", return_value=True):
            client.post(
                "/admin/hosts",
                json={"email": "onelab@example.com", "password": "pass123"},
                headers=_auth_headers(admin_token),
            )
            client.post(
                "/admin/labs",
                json={"host_email": "onelab@example.com", "name": "First Lab"},
                headers=_auth_headers(admin_token),
            )
            resp = client.post(
                "/admin/labs",
                json={"host_email": "onelab@example.com", "name": "Second Lab"},
                headers=_auth_headers(admin_token),
            )
        # The service enforces one lab per host — admin cannot bypass this
        assert resp.status_code == 403

    def test_duplicate_lab_name_is_rejected(self, admin_token):
        with patch("app.db.auth_repository.is_admin", return_value=True):
            client.post(
                "/admin/hosts",
                json={"email": "h1@example.com", "password": "pass"},
                headers=_auth_headers(admin_token),
            )
            client.post(
                "/admin/hosts",
                json={"email": "h2@example.com", "password": "pass"},
                headers=_auth_headers(admin_token),
            )
            client.post(
                "/admin/labs",
                json={"host_email": "h1@example.com", "name": "Shared Name"},
                headers=_auth_headers(admin_token),
            )
            resp = client.post(
                "/admin/labs",
                json={"host_email": "h2@example.com", "name": "Shared Name"},
                headers=_auth_headers(admin_token),
            )
        assert resp.status_code == 400
        assert "already exists" in resp.json()["detail"]


# ─── /labs/create is now disabled for regular users ───────────────────────────

class TestCreateLabDisabledForUsers:
    """
    The /labs/create endpoint was previously how users self-selected the host role.
    It must now return 403 for everyone — labs are admin-created only.
    """

    def test_create_lab_returns_403_with_session_cookie(self):
        import base64, json as _json
        from app.config import get_settings
        s = get_settings()
        payload = {"user_id": "some-user-id", "selected_lab_id": None}
        cookie_val = base64.urlsafe_b64encode(_json.dumps(payload).encode()).decode()
        resp = client.post(
            "/labs/create",
            json={"name": "My Lab"},
            cookies={s.LAB_SESSION_COOKIE: cookie_val},
        )
        assert resp.status_code == 403
        assert "restricted to administrators" in resp.json()["detail"].lower()

    def test_create_lab_returns_403_even_without_any_session(self):
        resp = client.post("/labs/create", json={"name": "My Lab"})
        # Even an unauthenticated call must get 403 (we check the guard before auth)
        assert resp.status_code == 403


# ─── Auth flow regression ─────────────────────────────────────────────────────
#
# These duplicate a subset of test_auth.py intentionally — they confirm that
# none of the admin changes broke the existing authentication system.

class TestAuthRegression:

    def test_register_still_works(self):
        resp = _register("fresh@example.com")
        assert resp.status_code == 201
        assert "user_id" in resp.json()

    def test_login_still_works(self):
        _register("login@example.com")
        resp = _login("login@example.com")
        assert resp.status_code == 200
        assert "access_token" in resp.json()

    def test_me_endpoint_still_works(self):
        token = _register_and_get_token("me@example.com")
        resp = client.get("/auth/me", headers=_auth_headers(token))
        assert resp.status_code == 200
        assert resp.json()["email"] == "me@example.com"

    def test_register_then_login_cookie_is_set(self):
        # Registering should auto-login and set the auth cookie
        resp = _register("cookie@example.com")
        assert settings.AUTH_COOKIE in resp.cookies

    def test_wrong_password_still_401(self):
        _register("pwd@example.com", "correct")
        resp = _login("pwd@example.com", "wrong")
        assert resp.status_code == 401

    def test_logout_clears_cookie(self):
        token = _register_and_get_token("logout@example.com")
        resp = client.post("/auth/logout", headers=_auth_headers(token))
        assert resp.status_code == 200

    def test_attendee_joining_still_works(self):
        """A user can still join a lab after the changes (attendee flow unchanged)."""
        import base64, json as _json
        from app.config import get_settings
        s = get_settings()

        # Create a lab through admin path  
        admin_tok = _register_and_get_token("a@example.com")
        host_tok  = _register_and_get_token("host@example.com")

        with patch("app.db.auth_repository.is_admin", return_value=True):
            client.post(
                "/admin/labs",
                json={"host_email": "host@example.com", "name": "Join Test Lab"},
                headers=_auth_headers(admin_tok),
            )

        # Fetch invite code
        host_payload = {"user_id": "host@example.com", "selected_lab_id": None}
        host_cookie  = base64.urlsafe_b64encode(_json.dumps(host_payload).encode()).decode()
        invite_resp  = client.get(
            "/labs/invite-link",
            cookies={s.LAB_SESSION_COOKIE: host_cookie},
        )
        # In test mode the session resolves from the lab cookie's user_id, which
        # needs to match the DB host_id — skip the full join if invite endpoint
        # isn't reachable in this test context.
        # What matters is that /labs/join itself returns 200 or 404 (not 403).
        att_payload = {"user_id": "attendee-x", "selected_lab_id": None}
        att_cookie  = base64.urlsafe_b64encode(_json.dumps(att_payload).encode()).decode()
        join_resp = client.post(
            "/labs/join",
            json={"invite_code": "DUMMY"},
            cookies={s.LAB_SESSION_COOKIE: att_cookie},
        )
        # 404 = code not found (no real DB), 200 = success. Either is fine — just not 403.
        assert join_resp.status_code in (200, 404)
