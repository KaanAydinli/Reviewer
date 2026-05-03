from __future__ import annotations

import io
import logging
import re
import shutil
import tempfile
import threading
import uuid
import zipfile
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ..database.models import ConversionJob, ReviewPaper, Template, Venue
from ..git_loader.constants import PAPER_SNAPSHOTS_DIR, TEMPLATE_SNAPSHOTS_DIR

log = logging.getLogger(__name__)
from ..git_loader.git_project_loader import GitProjectLoader
from ..models.enums import ProjectFileType
from ..paper_converter.paper_converter import PaperConverter
from ..parser.paper_parser import PaperParser
from ..schemas import AnonymizeRequest, ConversionJobOut, ConvertRequest
from ..storage import upload_conversion_zip, download_conversion_zip, conversion_path, upload_paper_directory, download_paper_to_directory
from ..parser.project_loader import OverleafProjectLoader
from .analysis_service import _build_venue_profile
from .template_service import _accept_invite_via_ai

GENERATED_CONVERSION_DIR = Path(__file__).resolve().parents[1] / "generated" / "conversions"


@dataclass(frozen=True, slots=True)
class PaperSource:
    id: uuid.UUID
    overleaf_url: str
    overleaf_invite_url: str
    main_tex_path: str | None = None


@dataclass(frozen=True, slots=True)
class BundleSource:
    project_ref: str
    main_tex_path: str | None = None
    error_label: str = "project"


# ---------- Output converter ----------

def _job_to_out(job: ConversionJob) -> ConversionJobOut:
    result = job.result_json or {}
    return ConversionJobOut(
        id=job.id,
        paper_id=job.paper_id,
        output_paper_id=job.output_paper_id,
        triggered_by=str(job.triggered_by),
        triggered_at=job.triggered_at,
        completed_at=job.completed_at,
        status=job.status,
        job_type=job.job_type,
        source_venue_id=job.source_venue_id,
        target_venue_id=job.target_venue_id,
        stage=result.get("stage"),
        output_mode=job.output_mode,
        output_url=job.output_url,
        output_main_tex_path=job.output_main_tex_path,
        output_bundle_path=job.output_bundle_path,
        output_tex=job.output_tex,
        similarity_score=result.get("similarity_score"),
        attempts=result.get("attempts"),
        errors=result.get("errors", []),
        warnings=result.get("warnings", []),
    )


# ---------- Service functions ----------

def convert(
    db: Session,
    paper_id: uuid.UUID,
    body: ConvertRequest,
    triggered_by: uuid.UUID,
) -> ConversionJobOut:
    paper = _require_paper(db, paper_id)
    _require_venue(db, body.source_venue_id)
    _require_venue(db, body.target_venue_id)
    _require_template(db, body.target_template_id)

    job = ConversionJob(
        paper_id=paper.id,
        triggered_by=triggered_by,
        job_type="convert",
        source_venue_id=body.source_venue_id,
        target_venue_id=body.target_venue_id,
        status="running",
        output_mode=body.output_mode,
        result_json={"stage": "queued", "errors": [], "warnings": []},
    )
    db.add(job)
    db.commit()
    db.refresh(job)

    job_id = job.id
    threading.Thread(
        target=_run_convert_bg,
        args=(job_id, paper_id, body),
        daemon=True,
    ).start()

    return _job_to_out(job)


def anonymize(
    db: Session,
    paper_id: uuid.UUID,
    body: AnonymizeRequest,
    triggered_by: uuid.UUID,
) -> ConversionJobOut:
    paper = _require_paper(db, paper_id)
    _require_venue(db, body.venue_id)

    job = ConversionJob(
        paper_id=paper.id,
        triggered_by=triggered_by,
        job_type="anonymize",
        source_venue_id=body.venue_id,
        target_venue_id=body.venue_id,
        status="running",
        output_mode=body.output_mode,
        result_json={"stage": "queued", "errors": [], "warnings": []},
    )
    db.add(job)
    db.commit()
    db.refresh(job)

    job_id = job.id
    threading.Thread(
        target=_run_anonymize_bg,
        args=(job_id, paper_id, body),
        daemon=True,
    ).start()

    return _job_to_out(job)


# ---------- Background workers ----------

def _run_convert_bg(job_id: int, paper_id: uuid.UUID, body: ConvertRequest) -> None:
    from ..database.base import get_session_factory
    session_factory = get_session_factory()
    db: Session = session_factory()
    try:
        job = db.get(ConversionJob, job_id)
        if not job:
            return
        paper = _require_paper(db, paper_id)
        source_venue = _require_venue(db, body.source_venue_id)
        target_venue = _require_venue(db, body.target_venue_id)
        target_template = _require_template(db, body.target_template_id)

        paper_source = PaperSource(
            id=paper.id,
            overleaf_url=paper.overleaf_url,
            overleaf_invite_url=paper.overleaf_invite_url,
            main_tex_path=paper.main_tex_path,
        )
        target_template_git_url = target_template.git_url
        target_template_main_file = target_template.main_file
        bundle_source = BundleSource(
            project_ref=target_template_git_url,
            main_tex_path=target_template_main_file,
            error_label="template",
        )
        source_profile = _build_venue_profile(source_venue)
        target_profile = _build_venue_profile(target_venue)

        try:
            _set_job_stage(db, job, "loading_target_template")
            target_template_tex = _load_template_tex(target_template_git_url, main_file=target_template_main_file)
            _set_job_stage(db, job, "loading_source_paper")
            parse_result = _parse_paper(paper_source, source_profile, db)
            _set_job_stage(db, job, "rewriting_and_validating")
            result = PaperConverter().convert(parse_result, source_profile, target_profile, target_template_tex)

            generated_main_tex_path = _resolve_generated_main_tex_path(
                main_tex_path=paper_source.main_tex_path,
                requested_path=body.generated_main_tex_path,
                suffix=target_venue.slug,
            )
            output_tex = result.review_tex if result.success else result.last_attempt_tex
            if output_tex:
                _set_job_stage(db, job, "building_output")
                try:
                    _deliver_output(
                        bundle_source=bundle_source,
                        paper_source=BundleSource(
                            project_ref=paper_source.overleaf_url,
                            main_tex_path=paper_source.main_tex_path,
                            error_label="paper",
                        ),
                        job=job,
                        output_mode=body.output_mode,
                        generated_tex=output_tex,
                        generated_main_tex_path=generated_main_tex_path,
                    )
                except Exception:
                    _clear_output_fields(job)
            else:
                _clear_output_fields(job)
            job.result_json = {
                "similarity_score": result.similarity_score,
                "attempts": result.attempts,
                "errors": result.errors,
                "warnings": result.warnings,
                "delivery_mode": body.output_mode,
                "stage": "completed" if result.success else "rewriting_and_validating",
            }
            job.status = "completed" if result.success else "failed"
            job.completed_at = datetime.now(timezone.utc)
            db.commit()
        except Exception as exc:
            log.exception("Convert job %s failed", job_id)
            db.rollback()
            _clear_output_fields(job)
            job.result_json = {"errors": [str(exc)], "warnings": [], "stage": "failed"}
            job.status = "failed"
            job.completed_at = datetime.now(timezone.utc)
            db.commit()
    finally:
        db.close()


def _run_anonymize_bg(job_id: int, paper_id: uuid.UUID, body: AnonymizeRequest) -> None:
    from ..database.base import get_session_factory
    session_factory = get_session_factory()
    db: Session = session_factory()
    try:
        job = db.get(ConversionJob, job_id)
        if not job:
            return
        paper = _require_paper(db, paper_id)
        venue = _require_venue(db, body.venue_id)

        paper_source = PaperSource(
            id=paper.id,
            overleaf_url=paper.overleaf_url,
            overleaf_invite_url=paper.overleaf_invite_url,
            main_tex_path=paper.main_tex_path,
        )
        bundle_source = BundleSource(
            project_ref=paper.overleaf_url,
            main_tex_path=paper.main_tex_path,
            error_label="paper",
        )
        venue_profile = _build_venue_profile(venue)

        try:
            _set_job_stage(db, job, "loading_source_paper")
            parse_result = _parse_paper(paper_source, venue_profile, db)
            _set_job_stage(db, job, "rewriting_and_validating")
            result = PaperConverter().anonymize(parse_result, venue_profile)

            generated_main_tex_path = _resolve_generated_main_tex_path(
                main_tex_path=paper_source.main_tex_path,
                requested_path=body.generated_main_tex_path,
                suffix="anonymized",
            )
            output_tex = result.review_tex if result.success else result.last_attempt_tex
            if output_tex:
                _set_job_stage(db, job, "building_output")
                try:
                    _deliver_output(
                        bundle_source=bundle_source,
                        job=job,
                        output_mode=body.output_mode,
                        generated_tex=output_tex,
                        generated_main_tex_path=generated_main_tex_path,
                    )
                except Exception:
                    _clear_output_fields(job)
            else:
                _clear_output_fields(job)
            job.result_json = {
                "similarity_score": result.similarity_score,
                "attempts": result.attempts,
                "errors": result.errors,
                "warnings": result.warnings,
                "delivery_mode": body.output_mode,
                "stage": "completed" if result.success else "rewriting_and_validating",
            }
            job.status = "completed" if result.success else "failed"
            job.completed_at = datetime.now(timezone.utc)
            db.commit()
        except Exception as exc:
            log.exception("Anonymize job %s failed", job_id)
            db.rollback()
            _clear_output_fields(job)
            job.result_json = {"errors": [str(exc)], "warnings": [], "stage": "failed"}
            job.status = "failed"
            job.completed_at = datetime.now(timezone.utc)
            db.commit()
    finally:
        db.close()


_STALE_JOB_MINUTES = 10


def _expire_stale_jobs(db: Session, jobs: list[ConversionJob]) -> None:
    now = datetime.now(timezone.utc)
    changed = False
    for job in jobs:
        if job.status != "running":
            continue
        triggered = job.triggered_at
        if triggered and triggered.tzinfo is None:
            triggered = triggered.replace(tzinfo=timezone.utc)
        if triggered and (now - triggered).total_seconds() > _STALE_JOB_MINUTES * 60:
            job.status = "failed"
            job.completed_at = now
            job.result_json = {"errors": ["Job timed out — server may have restarted"], "warnings": [], "stage": "failed"}
            changed = True
    if changed:
        db.commit()


def get_all_for_paper(db: Session, paper_id: uuid.UUID) -> list[ConversionJobOut]:
    _require_paper(db, paper_id)
    jobs = (
        db.query(ConversionJob)
        .filter_by(paper_id=paper_id)
        .order_by(ConversionJob.triggered_at.desc())
        .all()
    )
    _expire_stale_jobs(db, jobs)
    return [_job_to_out(j) for j in jobs]


def get_by_id(db: Session, job_id: int) -> ConversionJobOut:
    job = db.get(ConversionJob, job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Conversion job not found")
    _expire_stale_jobs(db, [job])
    return _job_to_out(job)


def delete_job(db: Session, job_id: int) -> None:
    job = db.get(ConversionJob, job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Conversion job not found")
    if job.status == "running":
        raise HTTPException(status_code=409, detail="Cannot delete a running job")
    if job.output_bundle_path:
        from ..storage import delete_conversion_zip
        try:
            delete_conversion_zip(job.id)
        except Exception:
            pass
    db.delete(job)
    db.commit()


def get_download_bundle(db: Session, job_id: int) -> tuple[str, bytes]:
    job = db.get(ConversionJob, job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Conversion job not found")
    if job.output_mode != "download_bundle":
        raise HTTPException(status_code=409, detail="This conversion job is not a download bundle")
    if not job.output_bundle_path:
        raise HTTPException(status_code=409, detail="Download bundle is not available for this conversion job")
    try:
        data = download_conversion_zip(job_id)
    except RuntimeError as exc:
        raise HTTPException(status_code=409, detail=f"Could not retrieve download bundle: {exc}") from exc
    return f"conversion-{job_id}.zip", data


# ---------- Helpers ----------

def _require_paper(db: Session, paper_id: uuid.UUID) -> ReviewPaper:
    paper = db.get(ReviewPaper, paper_id)
    if not paper:
        raise HTTPException(status_code=404, detail="Paper not found")
    return paper


def _require_venue(db: Session, venue_id: int) -> Venue:
    venue = db.get(Venue, venue_id)
    if not venue:
        raise HTTPException(status_code=404, detail=f"Venue {venue_id} not found")
    return venue


def _require_template(db: Session, template_id: int) -> Template:
    template = db.get(Template, template_id)
    if not template:
        raise HTTPException(status_code=404, detail="Template not found")
    return template


def _load_template_tex(template_git_url: str, *, main_file: str | None = None) -> str:
    project_id = GitProjectLoader.extract_project_id(template_git_url)
    if not project_id:
        raise HTTPException(status_code=422, detail="Could not parse project ID from template git_url")
    load_result = GitProjectLoader().load_or_pull(
        project_id,
        cached_path=TEMPLATE_SNAPSHOTS_DIR / project_id,
        main_file=main_file or None,
        tex_only=True,
    )
    if not load_result.success:
        msgs = "; ".join(i.message for i in load_result.issues)
        raise HTTPException(status_code=422, detail=f"Could not load template: {msgs}")
    project = load_result.project
    tex_file = project.main_tex_file if project else None
    if not tex_file:
        raise HTTPException(status_code=422, detail="No main .tex file found in template")
    return PaperParser()._inline_tex(tex_file.content, project)


def _parse_paper(paper: PaperSource, venue_profile, db: Session | None = None):
    paper_id = str(paper.id)
    project_id = GitProjectLoader.extract_project_id(paper.overleaf_url)
    if not project_id:
        raise ValueError(f"Could not parse project ID from: {paper.overleaf_url}")
    snapshot_dir = PAPER_SNAPSHOTS_DIR / paper_id

    db_paper = db.get(ReviewPaper, paper.id) if db else None
    # Prefer the persistent local snapshot when it already exists.
    if snapshot_dir.exists():
        load_result = OverleafProjectLoader().load(
            str(snapshot_dir),
            main_file=paper.main_tex_path or None,
            project_name=project_id,
        )
        if load_result.success:
            return PaperParser().parse(paper_id, load_result.project, venue_profile)

    # Restore the Supabase snapshot into the persistent snapshot dir when available.
    if db_paper and db_paper.local_path:
        try:
            download_paper_to_directory(paper_id, snapshot_dir)
            load_result = OverleafProjectLoader().load(
                str(snapshot_dir),
                main_file=paper.main_tex_path or None,
                project_name=project_id,
            )
            if load_result.success:
                return PaperParser().parse(paper_id, load_result.project, venue_profile)
        except Exception:
            pass  # fall through to re-clone

    # Clone fresh into the persistent snapshot dir, then upload to Supabase.
    _accept_invite_via_ai(paper.overleaf_invite_url)
    load_result = GitProjectLoader().load_or_pull(
        project_id,
        cached_path=snapshot_dir,
        main_file=paper.main_tex_path or None,
    )
    if not load_result.success:
        msgs = "; ".join(i.message for i in load_result.issues)
        raise RuntimeError(f"Failed to load paper project: {msgs}")

    if db_paper and snapshot_dir.exists():
        try:
            upload_paper_directory(paper_id, snapshot_dir)
            db_paper.local_path = f"{paper_id}.zip"
            db.commit()
        except Exception:
            pass

    return PaperParser().parse(paper_id, load_result.project, venue_profile)


def _resolve_generated_main_tex_path(
    main_tex_path: str | None,
    requested_path: str | None,
    suffix: str,
) -> str:
    if requested_path:
        return requested_path

    source_path = main_tex_path or "main.tex"
    source = Path(source_path)
    stem = source.stem or "main"
    ext = source.suffix or ".tex"
    return str(source.with_name(f"{stem}_{suffix}{ext}"))


def _deliver_output(
    bundle_source: BundleSource,
    job: ConversionJob,
    output_mode: str,
    generated_tex: str,
    generated_main_tex_path: str,
    paper_source: BundleSource | None = None,
) -> None:
    if output_mode == "download_bundle":
        bundle_path = _persist_download_bundle(
            bundle_source=bundle_source,
            paper_source=paper_source,
            job=job,
            generated_main_tex_path=generated_main_tex_path,
            generated_tex=generated_tex,
        )
        job.output_tex = generated_tex
        job.output_main_tex_path = generated_main_tex_path
        job.output_bundle_path = bundle_path  # Supabase storage path
        job.output_url = f"/paper-analysis/conversions/{job.id}/download"
        return

    if output_mode == "in_place":
        raise HTTPException(
            status_code=501,
            detail=(
                "In-place delivery is not implemented yet. "
                "The planned behavior is to add the generated .tex file into the same Overleaf project "
                "without overwriting the original files."
            ),
        )

    if output_mode == "new_project":
        raise HTTPException(
            status_code=501,
            detail="New-project delivery is not implemented yet.",
        )

    raise HTTPException(status_code=422, detail=f"Unsupported output_mode '{output_mode}'")


def _clear_output_fields(job: ConversionJob) -> None:
    job.output_main_tex_path = None
    job.output_bundle_path = None
    job.output_url = None
    job.output_tex = None


def _set_job_stage(db: Session, job: ConversionJob, stage: str) -> None:
    current = dict(job.result_json or {})
    current["stage"] = stage
    job.result_json = current
    db.commit()
    db.refresh(job)


def _clone_project_tree_for_bundle(bundle_source: BundleSource) -> Path:
    project_id = GitProjectLoader.extract_project_id(bundle_source.project_ref)
    if not project_id:
        raise HTTPException(
            status_code=422,
            detail=f"Could not parse project ID from {bundle_source.error_label} source",
        )

    temp_root = Path(tempfile.mkdtemp(prefix="conversion_bundle_"))
    project_dir = temp_root / project_id
    load_result = GitProjectLoader().load(
        project_id,
        main_file=bundle_source.main_tex_path or None,
        persist_to=project_dir,
        tex_only=False,  # full clone — figures, bib, and all assets needed for the bundle
    )
    if not project_dir.exists():
        msgs = "; ".join(i.message for i in load_result.issues)
        raise HTTPException(
            status_code=422,
            detail=(
                f"Could not clone {bundle_source.error_label} project for download bundle: "
                f"{msgs or 'unknown error'}"
            ),
        )
    return project_dir


# Extensions that come from the template (venue class/style support).
_TEMPLATE_STYLE_EXTENSIONS = frozenset({".cls", ".sty", ".bst"})

_INPUT_PATTERN = re.compile(r"\\(?:input|include)\{([^}]+)\}")


def _referenced_tex_paths(tex: str) -> set[str]:
    """
    Returns the set of relative .tex paths explicitly \\input/\\include'd
    in tex. Tries both the raw name and with '.tex' appended.
    """
    paths: set[str] = set()
    for match in _INPUT_PATTERN.finditer(tex):
        ref = match.group(1).strip()
        if not ref.endswith(".tex"):
            ref += ".tex"
        paths.add(ref)
    return paths


def _build_download_bundle(
    template_dir: Path,
    generated_main_tex_path: str,
    generated_tex: str,
    paper_dir: Path | None = None,
) -> bytes:
    """
    Builds a ZIP containing only what is needed to compile the converted paper:
      1. Paper non-tex assets (figures, .bib, etc.) — from paper_dir
      2. Paper .tex files that are explicitly \\input/\\include'd by the converted tex
      3. Template style files (.cls, .sty, .bst) — from template_dir
      4. The converted main .tex — injected directly

    When paper_dir is None (anonymize mode) template_dir IS the paper project,
    so we include all its files (minus the replaced main tex) plus the converted tex.
    """
    generated_path = Path(generated_main_tex_path).as_posix()
    referenced_tex = _referenced_tex_paths(generated_tex)
    zip_buffer = io.BytesIO()
    written_paths: set[str] = set()

    with zipfile.ZipFile(zip_buffer, mode="w", compression=zipfile.ZIP_DEFLATED) as archive:

        if paper_dir is not None:
            for file_path in paper_dir.rglob("*"):
                if not file_path.is_file() or ".git" in file_path.parts:
                    continue
                relative = file_path.relative_to(paper_dir).as_posix()
                suffix = file_path.suffix.lower()

                if suffix in _TEMPLATE_STYLE_EXTENSIONS:
                    continue  # style files come from the template
                if suffix == ".tex" and relative not in referenced_tex:
                    continue  # only include tex files the converted output actually uses

                archive.writestr(relative, file_path.read_bytes())
                written_paths.add(relative)

            # Template style files (.cls, .sty, .bst) for the target venue.
            for file_path in template_dir.rglob("*"):
                if not file_path.is_file() or ".git" in file_path.parts:
                    continue
                if file_path.suffix.lower() not in _TEMPLATE_STYLE_EXTENSIONS:
                    continue
                relative = file_path.relative_to(template_dir).as_posix()
                if relative not in written_paths:
                    archive.writestr(relative, file_path.read_bytes())
                    written_paths.add(relative)

        else:
            # Anonymize mode: template_dir IS the paper project — include everything
            # except the file being replaced by the converted tex.
            for file_path in template_dir.rglob("*"):
                if not file_path.is_file() or ".git" in file_path.parts:
                    continue
                relative = file_path.relative_to(template_dir).as_posix()
                if relative == generated_path:
                    continue
                archive.writestr(relative, file_path.read_bytes())
                written_paths.add(relative)

        # Always inject the converted tex last.
        archive.writestr(generated_path, generated_tex)

    return zip_buffer.getvalue()


def _persist_download_bundle(
    bundle_source: BundleSource,
    job: ConversionJob,
    generated_main_tex_path: str,
    generated_tex: str,
    paper_source: BundleSource | None = None,
) -> str:
    template_dir = _clone_project_tree_for_bundle(bundle_source)
    paper_dir: Path | None = None
    if paper_source is not None:
        paper_dir = _clone_project_tree_for_bundle(paper_source)
    try:
        bundle = _build_download_bundle(
            template_dir=template_dir,
            paper_dir=paper_dir,
            generated_main_tex_path=generated_main_tex_path,
            generated_tex=generated_tex,
        )
    finally:
        shutil.rmtree(template_dir, ignore_errors=True)
        if paper_dir is not None:
            shutil.rmtree(paper_dir, ignore_errors=True)

    return upload_conversion_zip(job.id, bundle)
