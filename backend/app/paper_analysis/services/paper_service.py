from __future__ import annotations

import uuid

from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from ..database.models import AnalysisRun, ConversionJob, MainPaper, Paper, Venue
from ..models.enums import ProjectFileType
from ..git_loader.git_project_loader import GitProjectLoader
from ..schemas import (
    AnalysisPaperCreateRequest,
    AnalysisPaperOut,
    AnalysisPaperUpdateRequest,
)
from .template_service import _accept_invite_via_ai


def _get_main_papers_created_by_shape(db: Session) -> tuple[str | None, bool]:
    row = db.execute(
        text(
            """
            SELECT data_type, is_nullable
            FROM information_schema.columns
            WHERE table_schema = 'public'
              AND table_name = 'main_papers'
              AND column_name = 'created_by'
            LIMIT 1
            """
        )
    ).first()
    if not row:
        return None, True
    return row[0], row[1] == "YES"


def _to_out(paper: Paper) -> AnalysisPaperOut:
    return AnalysisPaperOut(
        id=paper.id,
        main_paper_id=paper.main_paper_id,
        venue_id=paper.venue_id,
        lab_id=paper.lab_id,
        overleaf_url=paper.overleaf_url,
        overleaf_invite_url=paper.overleaf_invite_url,
        main_tex_path=paper.main_tex_path,
        title=paper.title,
        word_count=paper.word_count,
        page_count=paper.page_count,
        citation_style=paper.citation_style,
        is_converted=paper.is_converted,
        deadline=paper.deadline,
        status=paper.status,
        created_at=paper.created_at,
    )


def get_all(db: Session, lab_id: str | None = None, venue_id: int | None = None) -> list[AnalysisPaperOut]:
    query = db.query(Paper)
    if lab_id:
        try:
            query = query.filter_by(lab_id=uuid.UUID(lab_id))
        except ValueError as exc:
            raise HTTPException(status_code=422, detail="lab_id must be a valid UUID") from exc
    if venue_id is not None:
        query = query.filter_by(venue_id=venue_id)
    papers = query.order_by(Paper.created_at.desc()).all()
    return [_to_out(p) for p in papers]


def get_by_id(db: Session, paper_id: uuid.UUID) -> AnalysisPaperOut:
    paper = db.get(Paper, paper_id)
    if not paper:
        raise HTTPException(status_code=404, detail="Paper not found")
    return _to_out(paper)


def get_main_file_candidates(overleaf_url: str, overleaf_invite_url: str) -> list[str]:
    _accept_invite_via_ai(overleaf_invite_url)

    project_id = GitProjectLoader.extract_project_id(overleaf_url)
    if not project_id:
        raise HTTPException(
            status_code=422,
            detail="Could not parse an Overleaf project ID from the URL you provided.",
        )

    result = GitProjectLoader().load(project_id)
    if result.success and result.project:
        return [result.project.main_tex_file.path]
    if result.candidates:
        return result.candidates

    msgs = "; ".join(issue.message for issue in result.issues) or "Could not detect main tex candidates."
    raise HTTPException(status_code=422, detail=msgs)


def get_project_tex_files(db: Session, paper_id: uuid.UUID) -> list[str]:
    paper = db.get(Paper, paper_id)
    if not paper:
        raise HTTPException(status_code=404, detail="Paper not found")

    _accept_invite_via_ai(paper.overleaf_invite_url)

    project_id = GitProjectLoader.extract_project_id(paper.overleaf_url)
    if not project_id:
        raise HTTPException(
            status_code=422,
            detail="Could not parse an Overleaf project ID from the paper's Overleaf URL.",
        )

    result = GitProjectLoader().load(project_id, main_file=paper.main_tex_path or None)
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
    venue = db.get(Venue, body.venue_id)
    if not venue:
        raise HTTPException(status_code=404, detail=f"Venue {body.venue_id} not found")

    main_paper_id = body.main_paper_id
    if main_paper_id is not None:
        main_paper = db.get(MainPaper, main_paper_id)
        if not main_paper:
            raise HTTPException(status_code=404, detail="Main paper not found")
    else:
        created_by_type, created_by_nullable = _get_main_papers_created_by_shape(db)
        main_paper_created_by: uuid.UUID | None = created_by
        if created_by_type not in (None, "uuid"):
            if created_by_nullable:
                main_paper_created_by = None
            else:
                raise HTTPException(
                    status_code=500,
                    detail=(
                        "main_papers.created_by is still on the legacy schema. "
                        "Run the migration for that column before creating analysis papers."
                    ),
                )

        main_paper = MainPaper(
            title=body.title,
            created_by=main_paper_created_by,
            lab_id=body.lab_id,
        )
        db.add(main_paper)
        db.flush()
        main_paper_id = main_paper.id

    paper = Paper(
        main_paper_id=main_paper_id,
        venue_id=body.venue_id,
        lab_id=body.lab_id,
        overleaf_url=body.overleaf_url,
        overleaf_invite_url=body.overleaf_invite_url,
        main_tex_path=body.main_tex_path,
        title=body.title,
        word_count=body.word_count,
        page_count=body.page_count,
        citation_style=body.citation_style,
        status=body.status,
    )
    db.add(paper)
    db.commit()
    db.refresh(paper)
    return _to_out(paper)


def update(db: Session, paper_id: uuid.UUID, body: AnalysisPaperUpdateRequest) -> AnalysisPaperOut:
    paper = db.get(Paper, paper_id)
    if not paper:
        raise HTTPException(status_code=404, detail="Paper not found")

    if body.venue_id is not None:
        venue = db.get(Venue, body.venue_id)
        if not venue:
            raise HTTPException(status_code=404, detail=f"Venue {body.venue_id} not found")
        paper.venue_id = body.venue_id

    for field in (
        "title",
        "overleaf_url",
        "overleaf_invite_url",
        "main_tex_path",
        "word_count",
        "page_count",
        "citation_style",
        "is_converted",
        "deadline",
        "status",
    ):
        value = getattr(body, field)
        if value is not None:
            setattr(paper, field, value)

    db.commit()
    db.refresh(paper)
    return _to_out(paper)


def delete(db: Session, paper_id: uuid.UUID) -> None:
    paper = db.get(Paper, paper_id)
    if not paper:
        raise HTTPException(status_code=404, detail="Paper not found")

    has_runs = db.query(AnalysisRun.id).filter_by(paper_id=paper_id).first() is not None
    has_jobs = db.query(ConversionJob.id).filter(
        (ConversionJob.paper_id == paper_id) | (ConversionJob.output_paper_id == paper_id)
    ).first() is not None
    if has_runs or has_jobs:
        raise HTTPException(
            status_code=409,
            detail="Cannot delete paper with existing analysis runs or conversion jobs.",
        )

    db.delete(paper)
    db.commit()
