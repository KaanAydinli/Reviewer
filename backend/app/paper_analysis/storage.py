from __future__ import annotations

import io
import os
import zipfile
from pathlib import Path

from fastapi import HTTPException

BUCKET = "paper-analysis"
TEMPLATES_PREFIX = "templates"
CONVERSIONS_PREFIX = "conversion_jobs"


def _client():
    from app.db.db import supabase
    return supabase.storage.from_(BUCKET)


# ---------- Low-level ----------

def upload(storage_path: str, data: bytes, content_type: str = "application/octet-stream") -> None:
    try:
        _client().upload(storage_path, data, {"content-type": content_type, "upsert": "true"})
    except Exception as exc:
        raise RuntimeError(f"Supabase upload failed for '{storage_path}': {exc}") from exc


def download(storage_path: str) -> bytes:
    try:
        return bytes(_client().download(storage_path))
    except Exception as exc:
        raise RuntimeError(f"Supabase download failed for '{storage_path}': {exc}") from exc


def delete(storage_path: str) -> None:
    try:
        _client().remove([storage_path])
    except Exception:
        pass  # best-effort


# ---------- Conversions ----------

def conversion_path(job_id: int) -> str:
    return f"{CONVERSIONS_PREFIX}/conversion-{job_id}.zip"


def upload_conversion_zip(job_id: int, zip_bytes: bytes) -> str:
    path = conversion_path(job_id)
    upload(path, zip_bytes, content_type="application/zip")
    return path


def download_conversion_zip(job_id: int) -> bytes:
    return download(conversion_path(job_id))


# ---------- Templates ----------

def template_zip_path(project_id: str) -> str:
    return f"{TEMPLATES_PREFIX}/{project_id}.zip"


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
    upload(path, buf.getvalue(), content_type="application/zip")
    return path


def download_template_to_directory(project_id: str, target_dir: Path) -> None:
    """Download a template ZIP from Supabase and extract it into target_dir."""
    data = download(template_zip_path(project_id))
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
