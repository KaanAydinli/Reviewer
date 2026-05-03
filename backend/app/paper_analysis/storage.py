from __future__ import annotations

import io
import os
import zipfile
from pathlib import Path

from fastapi import HTTPException

CONVERSIONS_BUCKET = "paper-conversions"
TEMPLATES_BUCKET = "paper-templates"
GIT_PAPERS_BUCKET = "git-papers"


def _conversions_client():
    from app.db.db import supabase
    return supabase.storage.from_(CONVERSIONS_BUCKET)


def _templates_client():
    from app.db.db import supabase
    return supabase.storage.from_(TEMPLATES_BUCKET)


def _git_papers_client():
    from app.db.db import supabase
    return supabase.storage.from_(GIT_PAPERS_BUCKET)


# ---------- Low-level ----------

def _upload(client, storage_path: str, data: bytes, content_type: str = "application/octet-stream") -> None:
    """Upload bytes to a storage bucket, overwriting any existing object at the same path."""
    try:
        client.upload(storage_path, data, {"content-type": content_type, "upsert": "true"})
    except Exception as exc:
        raise RuntimeError(f"Supabase upload failed for '{storage_path}': {exc}") from exc


def _download(client, storage_path: str) -> bytes:
    """Download raw bytes from a storage bucket."""
    try:
        return bytes(client.download(storage_path))
    except Exception as exc:
        raise RuntimeError(f"Supabase download failed for '{storage_path}': {exc}") from exc


def _delete(client, storage_path: str) -> None:
    """Delete one storage object, ignoring missing-object errors."""
    try:
        client.remove([storage_path])
    except Exception:
        pass  # best-effort


# ---------- Conversions ----------

def conversion_path(job_id: int) -> str:
    return f"conversion-{job_id}.zip"


def upload_conversion_zip(job_id: int, zip_bytes: bytes) -> str:
    path = conversion_path(job_id)
    _upload(_conversions_client(), path, zip_bytes, content_type="application/zip")
    return path


def download_conversion_zip(job_id: int) -> bytes:
    return _download(_conversions_client(), conversion_path(job_id))


def delete_conversion_zip(job_id: int) -> None:
    _delete(_conversions_client(), conversion_path(job_id))


# ---------- Templates ----------

def template_zip_path(project_id: str) -> str:
    return f"{project_id}.zip"


def upload_template_directory(project_id: str, local_dir: Path) -> str:
    """Zip a cloned template directory and upload to Supabase. Returns the storage path."""
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
        for file_path in local_dir.rglob("*"):
            if not file_path.is_file():
                continue
            if ".git" in file_path.parts:
                continue
            zf.write(file_path, file_path.relative_to(local_dir))
    path = template_zip_path(project_id)
    _upload(_templates_client(), path, buf.getvalue(), content_type="application/zip")
    return path


def download_template_to_directory(project_id: str, target_dir: Path) -> None:
    """Download a template ZIP from Supabase and extract it into target_dir."""
    data = _download(_templates_client(), template_zip_path(project_id))
    target_dir.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(io.BytesIO(data)) as zf:
        zf.extractall(target_dir)


def ensure_template_local(project_id: str, snapshot_dir: Path) -> bool:
    """
    Ensure the template snapshot exists on local disk.
    Downloads from Supabase if missing. Returns True if available, False if not found anywhere.
    """
    if snapshot_dir.exists():
        return True
    try:
        download_template_to_directory(project_id, snapshot_dir)
        return True
    except RuntimeError:
        return False


# ---------- Git papers ----------

def paper_zip_path(paper_id: str) -> str:
    return f"{paper_id}.zip"


def upload_paper_directory(paper_id: str, local_dir: Path) -> str:
    """Zip a cloned paper directory and upload to Supabase. Returns the storage path."""
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
        for file_path in local_dir.rglob("*"):
            if not file_path.is_file():
                continue
            if ".git" in file_path.parts:
                continue
            zf.write(file_path, file_path.relative_to(local_dir))
    path = paper_zip_path(paper_id)
    _upload(_git_papers_client(), path, buf.getvalue(), content_type="application/zip")
    return path


def download_paper_to_directory(paper_id: str, target_dir: Path) -> None:
    """Download a paper ZIP from Supabase and extract it into target_dir."""
    data = _download(_git_papers_client(), paper_zip_path(paper_id))
    target_dir.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(io.BytesIO(data)) as zf:
        zf.extractall(target_dir)


def delete_paper_zip(paper_id: str) -> None:
    _delete(_git_papers_client(), paper_zip_path(paper_id))
