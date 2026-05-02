"""
One-time migration: upload local Overleaf snapshot directories to Supabase Storage.

Usage (from backend/):
    python -m app.paper_analysis.scripts.migrate_snapshots_to_supabase

For each subdirectory in OVERLEAF_SNAPSHOTS_DIR the script:
  1. Zips the directory (excluding .git)
  2. Uploads to paper-analysis/templates/{project_id}.zip in Supabase
  3. Updates the matching Template row's local_path to the Supabase path
"""
from __future__ import annotations

import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

from dotenv import load_dotenv

load_dotenv()

from app.paper_analysis.git_loader.constants import SNAPSHOTS_DIR
from app.paper_analysis.storage import upload_template_directory, template_zip_path
from app.paper_analysis.database.base import get_session_factory

MAX_WORKERS = 4


def _upload_one(snapshot_dir: Path) -> tuple[str, str | None, str | None]:
    """Returns (project_id, storage_path_or_None, error_or_None)."""
    project_id = snapshot_dir.name
    try:
        storage_path = upload_template_directory(project_id, snapshot_dir)
        return project_id, storage_path, None
    except RuntimeError as exc:
        return project_id, None, str(exc)


def run() -> None:
    if not SNAPSHOTS_DIR.exists():
        print(f"Snapshots directory not found: {SNAPSHOTS_DIR}")
        sys.exit(1)

    dirs = [d for d in SNAPSHOTS_DIR.iterdir() if d.is_dir()]
    if not dirs:
        print("No snapshot directories found.")
        return

    print(f"Uploading {len(dirs)} snapshots ({MAX_WORKERS} in parallel)...\n")

    results: list[tuple[str, str | None, str | None]] = []
    with ThreadPoolExecutor(max_workers=MAX_WORKERS) as pool:
        futures = {pool.submit(_upload_one, d): d for d in sorted(dirs)}
        for future in as_completed(futures):
            project_id, storage_path, error = future.result()
            if error:
                print(f"  FAILED  {project_id} — {error}")
            else:
                print(f"  OK      {project_id}  →  {storage_path}")
            results.append((project_id, storage_path, error))

    # Update DB for successful uploads
    factory = get_session_factory()
    db = factory()
    try:
        from app.paper_analysis.database.models import Template

        for project_id, storage_path, error in results:
            if not storage_path:
                continue
            template = (
                db.query(Template)
                .filter(Template.git_url.contains(project_id))
                .first()
            )
            if template:
                template.local_path = storage_path
                db.commit()
                print(f"  DB updated: template id={template.id}  local_path={storage_path}")
    finally:
        db.close()

    ok = sum(1 for _, s, _ in results if s)
    fail = len(results) - ok
    print(f"\nDone: {ok} uploaded, {fail} failed.")


if __name__ == "__main__":
    run()
