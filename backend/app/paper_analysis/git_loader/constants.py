import os
from pathlib import Path

OVERLEAF_GIT_BASE = "https://git.overleaf.com"
GIT_CLONE_TIMEOUT_SECONDS = 120       # tex-only / parse clones
BUNDLE_CLONE_TIMEOUT_SECONDS = 300    # full clones (figures, bib, binaries)

# Persistent snapshot dir — configurable via env, defaults to <repo_root>/overleaf_snapshots/
SNAPSHOTS_DIR = Path(
    os.getenv("OVERLEAF_SNAPSHOTS_DIR", Path(__file__).resolve().parents[4] / "overleaf_snapshots")
)
TEMPLATE_SNAPSHOTS_DIR = SNAPSHOTS_DIR / "templates"
PAPER_SNAPSHOTS_DIR = SNAPSHOTS_DIR / "papers"
CANDIDATE_SNAPSHOTS_DIR = SNAPSHOTS_DIR / "candidates"

# Word limit for the content snippet when no abstract is present
PARSE_SNIPPET_WORD_LIMIT = 500
