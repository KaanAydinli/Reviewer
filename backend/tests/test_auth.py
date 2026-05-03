import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.auth.auth_service import users_db
from unittest.mock import patch

client = TestClient(app)


@pytest.fixture(autouse=True)
def clear_users_db():
    users_db.clear()
    client.cookies.clear()


def test_register():
    response = client.post(
        "/auth/register",
        json={
            "email": "testuser@example.com",
            "password": "strongpassword123"
        }
    )

    assert response.status_code == 201
    data = response.json()

    assert "user_id" in data


def test_register_duplicate_email_returns_400():
    payload = {
        "email": "duplicate@example.com",
        "password": "strongpassword123"
    }

    first = client.post("/auth/register", json=payload)
    second = client.post("/auth/register", json=payload)

    assert first.status_code == 201
    assert second.status_code == 400
    assert second.json()["detail"] == "This email is already in use. Please sign in instead."


def test_register_invalid_email_returns_422():
    response = client.post(
        "/auth/register",
        json={
            "email": "not-an-email",
            "password": "strongpassword123"
        }
    )

    assert response.status_code == 422


def test_register_missing_password_returns_422():
    response = client.post(
        "/auth/register",
        json={
            "email": "nopassword@example.com"
        }
    )

    assert response.status_code == 422


def test_login():
    client.post(
        "/auth/register",
        json={
            "email": "loginuser@example.com",
            "password": "mypassword123"
        }
    )

    response = client.post(
        "/auth/login",
        json={
            "email": "loginuser@example.com",
            "password": "mypassword123"
        }
    )

    assert response.status_code == 200
    data = response.json()

    assert "access_token" in data
    assert data["token_type"] == "bearer"


def test_login_wrong_password_returns_401():
    client.post(
        "/auth/register",
        json={
            "email": "wrongpass@example.com",
            "password": "correctpassword123"
        }
    )

    response = client.post(
        "/auth/login",
        json={
            "email": "wrongpass@example.com",
            "password": "incorrectpassword123"
        }
    )

    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid email or password"


def test_login_nonexistent_user_returns_401():
    response = client.post(
        "/auth/login",
        json={
            "email": "nouser@example.com",
            "password": "somepassword123"
        }
    )

    assert response.status_code == 401
    assert response.json()["detail"] == "There is no account with this email address. Please first sign up."


def test_auth_me():
    client.post(
        "/auth/register",
        json={
            "email": "meuser@example.com",
            "password": "mypassword123"
        }
    )

    login_response = client.post(
        "/auth/login",
        json={
            "email": "meuser@example.com",
            "password": "mypassword123"
        }
    )

    token = login_response.json()["access_token"]

    response = client.get(
        "/auth/me",
        headers={"Authorization": f"Bearer {token}"}
    )

    assert response.status_code == 200


def test_auth_me_without_token_returns_401():
    response = client.get("/auth/me")

    assert response.status_code == 401
    assert response.json()["detail"] == "Not authenticated"


def test_auth_me_with_invalid_token_returns_401():
    response = client.get(
        "/auth/me",
        headers={"Authorization": "Bearer invalid.token.value"}
    )

    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid or expired token"


def test_google_login_is_new_user():
    # Test that a perfectly new Google user gets is_new_user: true
    with patch("app.auth.auth_routes.requests.get") as mock_get:
        mock_get.return_value.status_code = 200
        mock_get.return_value.json.return_value = {
            "email": "brandnew@google.com",
            "name": "Brand New"
        }

        response = client.post(
            "/auth/google",
            json={"access_token": "fake_google_access_token"}
        )

        assert response.status_code == 200
        data = response.json()
        assert "access_token" in data
        assert data["is_new_user"] is True


def test_google_login_existing_user():
    # Pre-register a user so they exist
    client.post(
        "/auth/register",
        json={"email": "existing@google.com", "password": "password123"}
    )

    # Test that an existing user gets is_new_user: false
    with patch("app.auth.auth_routes.requests.get") as mock_get:
        mock_get.return_value.status_code = 200
        mock_get.return_value.json.return_value = {
            "email": "existing@google.com",
            "name": "Existing User"
        }

        response = client.post(
            "/auth/google",
            json={"access_token": "fake_google_access_token"}
        )

        assert response.status_code == 200
        data = response.json()
        assert data["is_new_user"] is False


def test_forgot_password_sends_reset_email():
    client.post(
        "/auth/register",
        json={"email": "resetme@example.com", "password": "password123"},
    )

    with patch("app.auth.auth_service.send_email") as mock_send_email:
        response = client.post(
            "/auth/forgot-password",
            json={"email": "resetme@example.com"},
        )

    assert response.status_code == 200
    mock_send_email.assert_called_once()
    args, kwargs = mock_send_email.call_args
    assert kwargs.get("to") == "resetme@example.com"
    assert kwargs.get("subject") == "Password Reset Request"
    assert "reset-password?token=" in kwargs.get("message", "")


# ── Logout ─────────────────────────────────────────────────────────────────────

# Helper: register + login and return (token, cookie_jar_response)
def _register_and_login(email="logout@example.com", password="testpass123"):
    client.post("/auth/register", json={"email": email, "password": password})
    return client.post("/auth/login", json={"email": email, "password": password})


def test_logout_returns_200():
    # Any authenticated call to /auth/logout must succeed
    login_res = _register_and_login()
    token = login_res.json()["access_token"]

    response = client.post(
        "/auth/logout",
        headers={"Authorization": f"Bearer {token}"}
    )

    assert response.status_code == 200
    assert response.json()["message"] == "Successfully logged out"


def test_logout_clears_auth_cookie():
    from app.config import get_settings
    settings = get_settings()

    # Login so the client jar holds the cookie
    _register_and_login()

    # Cookie must be present before logout
    assert settings.AUTH_COOKIE in client.cookies

    logout_res = client.post("/auth/logout")

    # After logout the Set-Cookie header must instruct the browser to delete it.
    # FastAPI's delete_cookie sets max-age=0 / expires in the past, so the
    # cookie name still appears in the response headers with an empty value.
    set_cookie = logout_res.headers.get("set-cookie", "")
    assert settings.AUTH_COOKIE in set_cookie


def test_logout_makes_me_endpoint_return_401():
    # Log in, verify /auth/me works, log out, verify /auth/me returns 401
    login_res = _register_and_login("flowtest@example.com")
    token = login_res.json()["access_token"]

    # Confirm we are authenticated
    me_before = client.get("/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me_before.status_code == 200

    # Sign out — the server forgets the cookie
    client.post("/auth/logout")

    # The JWT itself is still technically valid (we use stateless JWTs),
    # but sending a request *without* any token should now be rejected
    me_after = client.get("/auth/me")
    assert me_after.status_code == 401


def test_logout_without_session_returns_200():
    # Calling logout with no cookie / no token should still succeed gracefully —
    # there is nothing to clear, but the endpoint should not error out
    response = client.post("/auth/logout")

    assert response.status_code == 200
    assert "logged out" in response.json()["message"].lower()


def test_double_logout_is_idempotent():
    # Logging out twice should not cause errors — the second call is a no-op
    _register_and_login("double@example.com")

    first = client.post("/auth/logout")
    second = client.post("/auth/logout")

    assert first.status_code == 200
    assert second.status_code == 200


def test_protected_route_blocked_after_logout():
    # After logout the auth cookie is gone; accessing a protected route without
    # the token in the header must be rejected with 401
    login_res = _register_and_login("protected@example.com")
    token = login_res.json()["access_token"]

    # Sanity-check: authenticated request works
    assert client.get("/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 200

    # Log out (clears the cookie in the client's jar)
    client.post("/auth/logout", headers={"Authorization": f"Bearer {token}"})
    client.cookies.clear()  # make sure the test client also drops the cookie

    # Now a cookie-less, token-less request must be blocked
    assert client.get("/auth/me").status_code == 401


def test_re_login_works_after_logout():
    # A user should be able to sign back in normally after signing out
    _register_and_login("relogin@example.com", "mypassword")

    client.post("/auth/logout")
    client.cookies.clear()

    # Log in again fresh
    login_again = client.post(
        "/auth/login",
        json={"email": "relogin@example.com", "password": "mypassword"}
    )

    assert login_again.status_code == 200
    assert "access_token" in login_again.json()
