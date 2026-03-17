from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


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