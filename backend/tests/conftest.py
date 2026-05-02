import sys
from importlib import import_module
from pathlib import Path
from fastapi.testclient import TestClient
import pytest

# Support both import styles used across the repo:
# - `from app.main import app`
# - `from backend.app.paper_analysis...`
TESTS_DIR = Path(__file__).resolve().parent
BACKEND_ROOT = TESTS_DIR.parent
REPO_ROOT = BACKEND_ROOT.parent

backend_root_str = str(BACKEND_ROOT)
if backend_root_str not in sys.path:
    sys.path.insert(0, backend_root_str)

repo_root_str = str(REPO_ROOT)
# Pytest also includes the current working directory as "" which resolves to
# the repo root here. Move both forms to the end so site-packages wins when
# importing the real `supabase` Python package.
for path_str in ("", repo_root_str):
    while path_str in sys.path:
        sys.path.remove(path_str)

sys.path.append(repo_root_str)

@pytest.fixture(autouse=True)
def clear_lab_database():
    try:
        database_module = import_module("backend.app.database")
    except ModuleNotFoundError:
        yield
        return

    get_db_connection = getattr(database_module, "get_db_connection", None)
    if get_db_connection is None:
        yield
        return

    conn = get_db_connection()
    conn.execute("DELETE FROM lab_management_labs")
    conn.execute("DELETE FROM memberships")
    conn.commit()
    conn.close()
    yield
    conn = get_db_connection()
    conn.execute("DELETE FROM lab_management_labs")
    conn.execute("DELETE FROM memberships")
    conn.commit()
    conn.close()

@pytest.fixture
def client():
    from app.main import app

    return TestClient(app)
