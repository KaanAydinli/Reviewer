from __future__ import annotations

import uuid

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ..database.models import AnalysisRun, ConversionJob, ReviewPaper, Venue
from ..models.enums import ProjectFileType
from ..git_loader.constants import CANDIDATE_SNAPSHOTS_DIR, PAPER_SNAPSHOTS_DIR
from ..git_loader.git_project_loader import GitProjectLoader
from ..schemas import (
    AnalysisPaperCreateRequest,
    AnalysisPaperOut,
    AnalysisPaperUpdateRequest,
)
from .template_service import _accept_invite_via_ai


# ---------- Output converters ----------

def _to_out(paper: ReviewPaper) -> AnalysisPaperOut:
    """Convert a ReviewPaper row into the analysis-facing API response shape."""
    from .tag_service import _to_out as _tag_to_out
    return AnalysisPaperOut(
        id=paper.id,
        lab_id=paper.lab_id,
        overleaf_url=paper.overleaf_url,
        overleaf_invite_url=paper.overleaf_invite_url,
        venue_id=paper.venue_id,
        main_tex_path=paper.main_tex_path,
        title=paper.title,
        status=paper.status,
        paper_type=paper.paper_type,
        created_at=paper.created_at,
        tag=_tag_to_out(paper.tag) if paper.tag else None,
    )


# ---------- Service functions ----------

def get_all(db: Session, lab_id: str | None = None, venue_id: int | None = None) -> list[AnalysisPaperOut]:
    """List analysis papers, optionally filtered by lab or venue."""
    query = db.query(ReviewPaper)
    if lab_id:
        try:
            query = query.filter_by(lab_id=uuid.UUID(lab_id))
        except ValueError as exc:
            raise HTTPException(status_code=422, detail="lab_id must be a valid UUID") from exc
    if venue_id is not None:
        query = query.filter_by(venue_id=venue_id)
    return [_to_out(p) for p in query.order_by(ReviewPaper.created_at.desc()).all()]


def get_by_id(db: Session, paper_id: uuid.UUID) -> AnalysisPaperOut:
    """Fetch one analysis paper by id."""
    return _to_out(_require_paper(db, paper_id))


def get_main_file_candidates(overleaf_url: str, overleaf_invite_url: str) -> list[str]:
    """Load a project and return candidate main TeX files."""
    _accept_invite_via_ai(overleaf_invite_url)
    project_id = GitProjectLoader.extract_project_id(overleaf_url)
    if not project_id:
        raise HTTPException(status_code=422, detail="Could not parse an Overleaf project ID from the URL you provided.")
    # Persist the clone so parse_service can reuse it instead of cloning again
    persist_path = CANDIDATE_SNAPSHOTS_DIR / project_id
    result = GitProjectLoader().load(project_id, tex_only=True, persist_to=persist_path)
    if result.success and result.project:
        return [result.project.main_tex_file.path]
    if result.candidates:
        return result.candidates
    msgs = "; ".join(issue.message for issue in result.issues) or "Could not detect main tex candidates."
    raise HTTPException(status_code=422, detail=msgs)


def get_project_tex_files(db: Session, paper_id: uuid.UUID) -> list[str]:
    """Return the main TeX file plus all TeX files reachable in the project."""
    paper = _require_paper(db, paper_id)
    _accept_invite_via_ai(paper.overleaf_invite_url)
    project_id = GitProjectLoader.extract_project_id(paper.overleaf_url)
    if not project_id:
        raise HTTPException(status_code=422, detail="Could not parse an Overleaf project ID from the paper's Overleaf URL.")
    result = GitProjectLoader().load_or_pull(
        project_id,
        cached_path=PAPER_SNAPSHOTS_DIR / str(paper.id),
        main_file=paper.main_tex_path or None,
    )
    if not result.success or not result.project:
        msgs = "; ".join(issue.message for issue in result.issues) or "Could not load project files."
        raise HTTPException(status_code=422, detail=msgs)
    tex_paths = [result.project.main_tex_file.path]
    tex_paths.extend(
        file.path
        for file in result.project.project_files
        if file.type in (ProjectFileType.TEX, ProjectFileType.MAIN_TEX)
    )
    return sorted(set(tex_paths))


def create(db: Session, body: AnalysisPaperCreateRequest, created_by: uuid.UUID) -> AnalysisPaperOut:
    """Create a new analysis paper record."""
    if body.venue_id is not None:
        venue = db.get(Venue, body.venue_id)
        if not venue:
            raise HTTPException(status_code=404, detail=f"Venue {body.venue_id} not found")

    paper = ReviewPaper(
        lab_id=body.lab_id,
        overleaf_url=body.overleaf_url,
        overleaf_invite_url=body.overleaf_invite_url,
        main_tex_path=body.main_tex_path,
        venue_id=body.venue_id,
        title=body.title,
        status=body.status,
        created_by=created_by,
    )
    db.add(paper)
    db.commit()
    db.refresh(paper)
    return _to_out(paper)


def update(db: Session, paper_id: uuid.UUID, body: AnalysisPaperUpdateRequest) -> AnalysisPaperOut:
    """Update editable analysis-paper fields."""
    paper = _require_paper(db, paper_id)

    if body.venue_id is not None:
        venue = db.get(Venue, body.venue_id)
        if not venue:
            raise HTTPException(status_code=404, detail=f"Venue {body.venue_id} not found")
        paper.venue_id = body.venue_id

    if body.paper_type is not None:
        from ..models.enums import PaperType
        valid = {t.value for t in PaperType}
        if body.paper_type not in valid:
            raise HTTPException(status_code=422, detail=f"Invalid paper_type. Must be one of: {sorted(valid)}")

    for field in ("title", "overleaf_url", "overleaf_invite_url", "main_tex_path", "status", "paper_type"):
        value = getattr(body, field)
        if value is not None:
            setattr(paper, field, value)

    db.commit()
    db.refresh(paper)
    return _to_out(paper)


def delete(db: Session, paper_id: uuid.UUID) -> None:
    """Delete a paper only when it has no dependent runs or conversion jobs."""
    paper = _require_paper(db, paper_id)

    has_runs = db.query(AnalysisRun.id).filter_by(paper_id=paper_id).first() is not None
    has_jobs = db.query(ConversionJob.id).filter_by(paper_id=paper_id).first() is not None
    if has_runs or has_jobs:
        raise HTTPException(
            status_code=409,
            detail="Cannot delete paper with existing analysis runs or conversion jobs.",
        )

    db.delete(paper)
    db.commit()


# ---------- Helpers ----------

def _require_paper(db: Session, paper_id: uuid.UUID) -> ReviewPaper:
    """Load a paper or raise a 404."""
    paper = db.get(ReviewPaper, paper_id)
    if not paper:
        raise HTTPException(status_code=404, detail="Paper not found")
    return paper
