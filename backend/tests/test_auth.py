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
    assert response.json()["detail"] == "Invalid email or password"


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