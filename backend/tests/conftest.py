from pathlib import Path
import sys
from fastapi.testclient import TestClient
import pytest

# Ensure backend root is on sys.path so imports like `from app.main import app` work in tests.
BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

# Wait to import app until sys.path is updated
from app.main import app
from app.lab.lab_service import labs, memberships

@pytest.fixture(autouse=True)
def clear_lab_sessions():
    labs.clear()
    memberships.clear()
    yield
    labs.clear()
    memberships.clear()

@pytest.fixture
def client():
    return TestClient(app)
