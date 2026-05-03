import sys
import os
from pathlib import Path
from fastapi.testclient import TestClient
import pytest
import psycopg2
from dotenv import load_dotenv

# Support both import styles used across the repo
TESTS_DIR = Path(__file__).resolve().parent
BACKEND_ROOT = TESTS_DIR.parent
REPO_ROOT = BACKEND_ROOT.parent

# Move REPO_ROOT to end to avoid shadowing site-packages 'supabase'
repo_root_str = str(REPO_ROOT)
backend_root_str = str(BACKEND_ROOT)

if backend_root_str not in sys.path:
    sys.path.insert(0, backend_root_str)

for path_str in ("", repo_root_str):
    while path_str in sys.path:
        sys.path.remove(path_str)
sys.path.append(repo_root_str)

# Load env
dotenv_path = BACKEND_ROOT / '.env'
load_dotenv(dotenv_path)

from app.main import app

TABLES_TO_CLEAR = [
    "lab_management_memberships",
    "lab_management_labs",
    "users"
]

@pytest.fixture(autouse=True)
def clear_database():
    db_url = os.getenv("SUPABASE_DB_URL")
    if not db_url:
        yield
        return

    try:
        conn = psycopg2.connect(db_url)
        cur = conn.cursor()
        
        # Use TRUNCATE CASCADE for a clean slate
        # This will clear the specified tables and anything that references them.
        cur.execute(f"TRUNCATE TABLE {', '.join(TABLES_TO_CLEAR)} CASCADE")
        
        conn.commit()
        cur.close()
        conn.close()
    except Exception as e:
        print(f"Warning: Could not clear database: {e}")
        
    yield

@pytest.fixture
def client():
    return TestClient(app)
