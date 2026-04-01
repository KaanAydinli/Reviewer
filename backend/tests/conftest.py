from pathlib import Path
import sys

# Ensure backend root is on sys.path so imports like `from app.main import app` work in tests.
BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))
