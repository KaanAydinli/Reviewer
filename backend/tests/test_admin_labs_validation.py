import pytest
from unittest.mock import patch
from fastapi.testclient import TestClient
from app.main import app
from app.config import get_settings
from app.auth.auth_service import users_db

client = TestClient(app)
settings = get_settings()

@pytest.fixture(autouse=True)
def reset_db():
    client.cookies.clear()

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

@pytest.fixture
def admin_token():
    _register("admin@example.com", "adminpass123")
    res = _login("admin@example.com", "adminpass123")
    return res.json()["access_token"]

class TestAdminLabValidation:

    def test_unique_lab_per_host_by_email(self, admin_token):
        # 1. Create host
        with patch("app.admin.admin_routes.is_admin", return_value=True):
            client.post(
                "/admin/hosts",
                json={"email": "host1@test.com", "password": "pass"},
                headers=_auth_headers(admin_token),
            )
            
            # 2. Create first lab - Success
            res1 = client.post(
                "/admin/labs",
                json={"host_email": "host1@test.com", "name": "Lab One"},
                headers=_auth_headers(admin_token),
            )
            assert res1.status_code == 201
            
            # 3. Create second lab for SAME host - Fail
            res2 = client.post(
                "/admin/labs",
                json={"host_email": "host1@test.com", "name": "Lab Two"},
                headers=_auth_headers(admin_token),
            )
            assert res2.status_code == 400
            assert "This host already owns a lab" in res2.json()["detail"]

    def test_case_insensitive_unique_lab_names_creation(self, admin_token):
        with patch("app.admin.admin_routes.is_admin", return_value=True):
            client.post("/admin/hosts", json={"email": "h1@test.com", "password": "p"}, headers=_auth_headers(admin_token))
            client.post("/admin/hosts", json={"email": "h2@test.com", "password": "p"}, headers=_auth_headers(admin_token))
            
            # Create "AI Lab"
            client.post("/admin/labs", json={"host_email": "h1@test.com", "name": "AI Lab"}, headers=_auth_headers(admin_token))
            
            # Try to create "ai lab" - Fail
            res = client.post("/admin/labs", json={"host_email": "h2@test.com", "name": "ai lab"}, headers=_auth_headers(admin_token))
            assert res.status_code == 400
            assert "already exists" in res.json()["detail"]
            
            # Try to create "Ai LAB" - Fail
            res2 = client.post("/admin/labs", json={"host_email": "h2@test.com", "name": "Ai LAB"}, headers=_auth_headers(admin_token))
            assert res2.status_code == 400

    def test_lab_name_update_validation(self, admin_token):
        with patch("app.admin.admin_routes.is_admin", return_value=True):
            client.post("/admin/hosts", json={"email": "h1@test.com", "password": "p"}, headers=_auth_headers(admin_token))
            client.post("/admin/hosts", json={"email": "h2@test.com", "password": "p"}, headers=_auth_headers(admin_token))
            
            res1 = client.post("/admin/labs", json={"host_email": "h1@test.com", "name": "Lab 1"}, headers=_auth_headers(admin_token))
            assert res1.status_code == 201, f"Failed to create Lab 1: {res1.json()}"
            l1 = res1.json()
            
            res2 = client.post("/admin/labs", json={"host_email": "h2@test.com", "name": "Lab 2"}, headers=_auth_headers(admin_token))
            assert res2.status_code == 201, f"Failed to create Lab 2: {res2.json()}"
            l2 = res2.json()
            
            lab1_id = l1["lab_id"]
            
            # Update Lab 1 to "Lab 2" (exists) - Fail
            res = client.patch(f"/admin/labs/{lab1_id}", json={"name": "Lab 2"}, headers=_auth_headers(admin_token))
            assert res.status_code == 400
            assert "already exists" in res.json()["detail"]
            
            # Update Lab 1 to "NEW NAME" - Success
            res2 = client.patch(f"/admin/labs/{lab1_id}", json={"name": "New Unique Name"}, headers=_auth_headers(admin_token))
            assert res2.status_code == 200
            assert res2.json()["new_name"] == "New Unique Name"

    def test_lab_name_whitespace_handling(self, admin_token):
         with patch("app.admin.admin_routes.is_admin", return_value=True):
            client.post("/admin/hosts", json={"email": "hw@test.com", "password": "p"}, headers=_auth_headers(admin_token))
            
            # Leading/trailing spaces
            res = client.post("/admin/labs", json={"host_email": "hw@test.com", "name": "  Space Lab  "}, headers=_auth_headers(admin_token))
            assert res.status_code == 201
            assert res.json()["lab_name"] == "Space Lab"
            
            # Empty name after trim
            client.post("/admin/hosts", json={"email": "he@test.com", "password": "p"}, headers=_auth_headers(admin_token))
            res2 = client.post("/admin/labs", json={"host_email": "he@test.com", "name": "   "}, headers=_auth_headers(admin_token))
            assert res2.status_code == 400
            assert "cannot be empty" in res2.json()["detail"]

    def test_host_email_case_insensitivity(self, admin_token):
        with patch("app.admin.admin_routes.is_admin", return_value=True):
            # Create user with uppercase email
            client.post("/admin/hosts", json={"email": "TEST@mail.com", "password": "pass"}, headers=_auth_headers(admin_token))
            
            # Create lab using lowercase email - Success
            res = client.post("/admin/labs", json={"host_email": "test@mail.com", "name": "Case Lab"}, headers=_auth_headers(admin_token))
            assert res.status_code == 201
            assert res.json()["host_email"].lower() == "test@mail.com"

    def test_update_nonexistent_lab(self, admin_token):
        with patch("app.admin.admin_routes.is_admin", return_value=True):
            res = client.patch("/admin/labs/00000000-0000-0000-0000-000000000000", json={"name": "Ghost Update"}, headers=_auth_headers(admin_token))
            assert res.status_code == 404
            assert "Lab not found" in res.json()["detail"]

    def test_invite_code_synchronization(self, admin_token):
        # 1. Admin creates a lab
        with patch("app.admin.admin_routes.is_admin", return_value=True):
            client.post("/admin/hosts", json={"email": "sync@test.com", "password": "p"}, headers=_auth_headers(admin_token))
            res = client.post("/admin/labs", json={"host_email": "sync@test.com", "name": "Sync Lab"}, headers=_auth_headers(admin_token))
            lab_id = res.json()["lab_id"]
            initial_code = res.json()["invite_code"]
            
            # 2. Host (or system) regenerates the invite code
            from app.lab.lab_service import regenerate_invite_code
            # We need the user_id for sync@test.com
            from app.db.auth_repository import get_user_by_email
            host_user = get_user_by_email("sync@test.com")
            new_code = regenerate_invite_code(host_user.id, lab_id)
            
            assert new_code != initial_code
            
            # 3. Admin panel must reflect the new code
            admin_res = client.get("/admin/labs", headers=_auth_headers(admin_token))
            labs = admin_res.json()["labs"]
            the_lab = next(l for l in labs if l["id"] == lab_id)
            assert the_lab["invite_code"] == new_code
