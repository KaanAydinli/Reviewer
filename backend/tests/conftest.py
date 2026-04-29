import sys
from pathlib import Path
from fastapi.testclient import TestClient
import pytest

# Support both import styles used across the repo:
# - `from app.main import app`
# - `from backend.app.paper_analysis...`
TESTS_DIR = Path(__file__).resolve().parent
BACKEND_ROOT = TESTS_DIR.parent
REPO_ROOT = BACKEND_ROOT.parent

for path in (REPO_ROOT, BACKEND_ROOT):
    path_str = str(path)
    if path_str not in sys.path:
        sys.path.insert(0, path_str)

# Wait to import app until sys.path is updated
from app.main import app
from backend.app.database import get_db_connection

@pytest.fixture(autouse=True)
def clear_lab_database():
    conn = get_db_connection()
    conn.execute("DELETE FROM lab_management_labs")
    conn.execute("DELETE FROM memberships")
    conn.commit()
    conn.close()
    yield
    # Optional: also clear after
    conn = get_db_connection()
    conn.execute("DELETE FROM lab_management_labs")
    conn.execute("DELETE FROM memberships")
    conn.commit()
    conn.close()

@pytest.fixture
def client():
    return TestClient(app)
