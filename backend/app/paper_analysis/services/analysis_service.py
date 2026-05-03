from __future__ import annotations

import dataclasses
import os
import uuid
from datetime import datetime, timezone

from fastapi import HTTPException
import httpx
from sqlalchemy.orm import Session

import concurrent.futures

from ..database.models import AnalysisRun, ReviewPaper, Venue
from ..format_checker.format_checker import FormatChecker
from ..git_loader.constants import PAPER_SNAPSHOTS_DIR
from ..git_loader.git_project_loader import GitProjectLoader
from ..storage import download_paper_to_directory, upload_paper_directory
from ..parser.project_loader import OverleafProjectLoader
from ..models.enums import CitationOrdering, WordCountTarget
from ..models.profiles import VenueProfile
from ..models.reports import FormatReport, ReferenceReport
from ..models.specs import CitationStyle as DomainCitationStyle
from ..models.specs import FormatSpec as DomainFormatSpec
from ..models.specs import ReferenceSpec as DomainReferenceSpec
from ..parser.paper_parser import PaperParser
from ..reference_checker.reference_checker import ReferenceChecker
from ..schemas import (
    AnalysisRunOut,
    AnalysisRunSummary,
    FormatReportSchema,
    ReferenceReportSchema,
    RunAnalysisRequest,
    RunCheckRequest,
)
from .template_service import _accept_invite_via_ai


# ---------- Domain model builders ----------

def _build_domain_format_spec(venue: Venue) -> DomainFormatSpec:
    """Convert a venue's stored format spec into the domain model used by the checker."""
    fs = venue.format_spec
    if not fs:
        return DomainFormatSpec(id=str(venue.id), style_id=venue.slug)

    return DomainFormatSpec(
        id=str(fs.id),
        style_id=venue.slug,
        required_document_class=fs.required_document_class,
        required_class_options=fs.required_class_options or [],
        forbidden_class_options=fs.forbidden_class_options or [],
        allowed_class_options=fs.allowed_class_options or [],
        required_packages=fs.required_packages or [],
        forbidden_packages=fs.forbidden_packages or [],
        required_font_size_pt=fs.required_font_size_pt,
        required_column_count=fs.required_column_count,
        required_paper_size=fs.required_paper_size,
        min_pages=fs.min_pages,
        max_pages=fs.max_pages,
        min_words=fs.min_words,
        max_words=fs.max_words,
        min_abstract_words=fs.min_abstract_words,
        max_abstract_words=fs.max_abstract_words,
        word_count_target=WordCountTarget(fs.word_count_target),
        include_references_in_word_count=fs.include_references_in_word_count,
        include_appendices_in_word_count=fs.include_appendices_in_word_count,
        include_footnotes_in_word_count=fs.include_footnotes_in_word_count,
        title_required=fs.title_required,
        min_authors=fs.min_authors,
        required_sections=fs.required_sections or [],
        section_order=fs.section_order or [],
        allow_geometry_override=fs.allow_geometry_override,
        allow_margin_setlength=fs.allow_margin_setlength,
        allow_line_spacing_override=fs.allow_line_spacing_override,
        allow_negative_vspace=fs.allow_negative_vspace,
        allow_fontsize_override=fs.allow_fontsize_override,
    )


def _build_domain_reference_spec(venue: Venue) -> DomainReferenceSpec:
    """Convert a venue's stored reference spec into the domain model used by the checker."""
    rs = venue.reference_spec
    if not rs:
        return DomainReferenceSpec(id=str(venue.id))

    accepted_styles = [
        DomainCitationStyle(
            id=str(link.citation_style.id),
            name=link.citation_style.name,
            bibliography_names=[b.name for b in link.citation_style.bibliography_names],
        )
        for link in rs.accepted_styles
    ]

    return DomainReferenceSpec(
        id=str(rs.id),
        accepted_styles=accepted_styles,
        citation_ordering=CitationOrdering(rs.citation_ordering),
        verify_via_crossref=rs.verify_via_crossref,
        description=rs.description or "",
    )


def _build_venue_profile(venue: Venue) -> VenueProfile:
    """Assemble the combined format/reference profile used during parsing and checks."""
    return VenueProfile(
        id=str(venue.id),
        format_spec=_build_domain_format_spec(venue),
        reference_spec=_build_domain_reference_spec(venue),
    )


# ---------- Output converters ----------

def _run_to_summary(run: AnalysisRun) -> AnalysisRunSummary:
    """Build the lightweight list-view shape for an analysis run."""
    violation_count = 0
    if run.format_report:
        violation_count += len(run.format_report.get("violations", []))
    if run.reference_report:
        violation_count += len(run.reference_report.get("violations", []))

    return AnalysisRunSummary(
        id=run.id,
        paper_id=run.paper_id,
        triggered_by=str(run.triggered_by),
        triggered_at=run.triggered_at,
        completed_at=run.completed_at,
        status=run.status,
        stage=run.stage,
        check_type=run.check_type,
        violation_count=violation_count,
    )


def _run_to_out(run: AnalysisRun) -> AnalysisRunOut:
    """Build the full API response shape for an analysis run."""
    return AnalysisRunOut(
        id=run.id,
        paper_id=run.paper_id,
        triggered_by=str(run.triggered_by),
        triggered_at=run.triggered_at,
        completed_at=run.completed_at,
        status=run.status,
        stage=run.stage,
        check_type=run.check_type,
        format_report=FormatReportSchema.model_validate(run.format_report) if run.format_report else None,
        reference_report=ReferenceReportSchema.model_validate(run.reference_report) if run.reference_report else None,
    )


# ---------- Core analysis runner ----------

def _run_with_timeout(fn, *, timeout: int, fallback):
    """Run work in a background thread and return a fallback on timeout."""
    with concurrent.futures.ThreadPoolExecutor(max_workers=1) as executor:
        future = executor.submit(fn)
        try:
            return future.result(timeout=timeout)
        except concurrent.futures.TimeoutError:
            return fallback


def _load_paper_project(db: Session, paper: ReviewPaper, project_id: str):
    """Load paper from Supabase snapshot if available, otherwise clone and upload."""
    paper_id = str(paper.id)
    snapshot_dir = PAPER_SNAPSHOTS_DIR / paper_id

    # Prefer the persistent local snapshot when it already exists.
    if snapshot_dir.exists():
        result = OverleafProjectLoader().load(
            str(snapshot_dir),
            main_file=paper.main_tex_path or None,
            project_name=project_id,
        )
        if result.success:
            return result

    # If we have a Supabase snapshot, restore it into the local snapshot dir.
    if paper.local_path:
        try:
            download_paper_to_directory(paper_id, snapshot_dir)
            result = OverleafProjectLoader().load(
                str(snapshot_dir),
                main_file=paper.main_tex_path or None,
                project_name=project_id,
            )
            if result.success:
                return result
        except (RuntimeError, Exception):
            pass  # fall through to re-clone

    # Clone fresh into the persistent snapshot dir, then upload to Supabase.
    load_result = GitProjectLoader().load_or_pull(
        project_id,
        cached_path=snapshot_dir,
        main_file=paper.main_tex_path or None,
    )
    if not load_result.success:
        msgs = "; ".join(i.message for i in load_result.issues)
        raise RuntimeError(f"Failed to load project: {msgs}")

    if snapshot_dir.exists():
        try:
            upload_paper_directory(paper_id, snapshot_dir)
            paper.local_path = f"{paper_id}.zip"
            db.commit()
        except Exception:
            pass  # non-fatal — result still returned

    return load_result


def _set_run_stage(db: Session, run: AnalysisRun, stage: str) -> None:
    """Persist one coarse-grained stage marker on the analysis run."""
    run.stage = stage
    db.commit()
    db.refresh(run)


def _execute_run(
    db: Session,
    paper: ReviewPaper,
    venue: Venue,
    run_format: bool,
    run_reference: bool,
    triggered_by: uuid.UUID,
) -> AnalysisRun:
    check_type = "both" if (run_format and run_reference) else ("format" if run_format else "reference")

    run = AnalysisRun(
        paper_id=paper.id,
        triggered_by=triggered_by,
        status="running",
        check_type=check_type,
    )
    db.add(run)
    db.flush()
    db.commit()
    db.refresh(run)

    try:
        _set_run_stage(db, run, "accepting_invite")
        _accept_invite_via_ai(paper.overleaf_invite_url)

        _set_run_stage(db, run, "cloning_project")
        project_id = GitProjectLoader.extract_project_id(paper.overleaf_url)
        if not project_id:
            raise ValueError(f"Could not parse project ID from: {paper.overleaf_url}")

        load_result = _load_paper_project(db, paper, project_id)

        _set_run_stage(db, run, "parsing")
        venue_profile = _build_venue_profile(venue)
        parse_result = PaperParser().parse(
            paper_id=str(paper.id),
            project=load_result.project,
            venue_profile=venue_profile,
        )
        paper_obj = parse_result.paper

        format_report_dict = None
        reference_report_dict = None

        if run_format:
            _set_run_stage(db, run, "running_format_check")
            fmt_report = _run_with_timeout(
                lambda: FormatChecker().run_check(paper_obj, venue_profile, load_result.project),
                timeout=45,
                fallback=FormatReport(summary="timed_out"),
            )
            format_report_dict = dataclasses.asdict(fmt_report)

        if run_reference:
            _set_run_stage(db, run, "running_reference_check")
            ref_report = _run_with_timeout(
                lambda: ReferenceChecker().run_check(paper_obj, venue_profile),
                timeout=45,
                fallback=ReferenceReport(summary="timed_out"),
            )
            reference_report_dict = dataclasses.asdict(ref_report)

        run.format_report = format_report_dict
        run.reference_report = reference_report_dict
        run.status = "completed"
        run.stage = "completed"
        run.completed_at = datetime.now(timezone.utc)

    except Exception as exc:
        run.status = "failed"
        run.completed_at = datetime.now(timezone.utc)
        db.commit()
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    db.commit()
    db.refresh(run)
    return run


# ---------- Service functions ----------

def run_analysis(db: Session, paper_id: uuid.UUID, body: RunAnalysisRequest, triggered_by: uuid.UUID) -> AnalysisRunOut:
    """Run the requested analysis checks for one paper."""
    paper, venue = _load_paper_and_venue(db, paper_id, body.venue_id)
    run = _execute_run(db, paper, venue, body.run_format_check, body.run_reference_check, triggered_by)
    return _run_to_out(run)


def run_format_check(db: Session, paper_id: uuid.UUID, body: RunCheckRequest, triggered_by: uuid.UUID) -> AnalysisRunOut:
    """Run only the format checker for one paper."""
    paper, venue = _load_paper_and_venue(db, paper_id, body.venue_id)
    run = _execute_run(db, paper, venue, run_format=True, run_reference=False, triggered_by=triggered_by)
    return _run_to_out(run)


def run_reference_check(db: Session, paper_id: uuid.UUID, body: RunCheckRequest, triggered_by: uuid.UUID) -> AnalysisRunOut:
    """Run only the reference checker for one paper."""
    paper, venue = _load_paper_and_venue(db, paper_id, body.venue_id)
    run = _execute_run(db, paper, venue, run_format=False, run_reference=True, triggered_by=triggered_by)
    return _run_to_out(run)


def post_reference_comments(db: Session, run_id: int) -> dict:
    """Post reference violations from an analysis run back into Overleaf."""
    run = db.get(AnalysisRun, run_id)
    if not run:
        raise HTTPException(status_code=404, detail="Analysis run not found")
    if run.check_type not in ("reference", "both"):
        raise HTTPException(status_code=409, detail="This analysis run does not contain a reference report")
    if not run.reference_report:
        raise HTTPException(status_code=409, detail="Reference report is missing for this analysis run")

    return _post_report_comments(db, run, run.reference_report, "reference-check")


def post_format_comments(db: Session, run_id: int) -> dict:
    """Post format violations from an analysis run back into Overleaf."""
    run = db.get(AnalysisRun, run_id)
    if not run:
        raise HTTPException(status_code=404, detail="Analysis run not found")
    if run.check_type not in ("format", "both"):
        raise HTTPException(status_code=409, detail="This analysis run does not contain a format report")
    if not run.format_report:
        raise HTTPException(status_code=409, detail="Format report is missing for this analysis run")

    return _post_report_comments(db, run, run.format_report, "format-check")


def _post_report_comments(db: Session, run: AnalysisRun, report: dict, prefix: str) -> dict:
    """Send one report's violations to the automation service for Overleaf commenting."""
    paper = db.get(ReviewPaper, run.paper_id)
    if not paper:
        raise HTTPException(status_code=404, detail="ReviewPaper not found for this analysis run")

    _accept_invite_via_ai(paper.overleaf_invite_url)

    ai_url = os.getenv("AI_SERVICE_URL", "http://localhost:2500")
    secret = os.getenv("PLAYWRIGHT_HANDSHAKE_SECRET", "").strip()
    header_name = os.getenv("PLAYWRIGHT_HANDSHAKE_HEADER", "x-playwright-handshake")

    if not secret:
        raise HTTPException(
            status_code=503,
            detail="PLAYWRIGHT_HANDSHAKE_SECRET is not configured — cannot post Overleaf comments.",
        )

    violations = report.get("violations", [])
    posted_count = 0

    for violation in violations:
        start_line = violation.get("start_line") or 1
        end_line = violation.get("end_line") or start_line
        if end_line < start_line:
            end_line = start_line

        message = str(violation.get("message") or "").strip()
        suggestion = str(violation.get("suggestion") or "").strip()
        rule_id = str(violation.get("rule_id") or prefix).strip()

        comment_parts = [f"[{prefix}:{rule_id}] {message}"]
        if suggestion:
            comment_parts.append(f"Suggestion: {suggestion}")
        comment_text = "\n\n".join(comment_parts)

        try:
            resp = httpx.post(
                f"{ai_url}/api/comments/post-range",
                json={
                    "projectNameOrLink": paper.overleaf_url,
                    "startLine": start_line,
                    "endLine": end_line,
                    "commentText": comment_text,
                },
                headers={header_name: secret},
                timeout=60.0,
            )
        except httpx.RequestError:
            raise HTTPException(status_code=502, detail="Could not reach the automation service to post Overleaf comments.")

        if resp.status_code != 200:
            report_label = prefix.replace("-", " ")
            response_detail = resp.text.strip()
            raise HTTPException(
                status_code=502,
                detail=(
                    f"Could not post one or more Overleaf comments for this {report_label} run. "
                    f"Automation service returned {resp.status_code}"
                    f"{f': {response_detail}' if response_detail else '.'}"
                ),
            )

        posted_count += 1

    return {"run_id": run.id, "posted_count": posted_count}


def get_all_for_paper(db: Session, paper_id: uuid.UUID) -> list[AnalysisRunSummary]:
    """List all analysis runs for one paper, newest first."""
    paper = _require_paper(db, paper_id)
    runs = (
        db.query(AnalysisRun)
        .filter_by(paper_id=paper.id)
        .order_by(AnalysisRun.triggered_at.desc())
        .all()
    )
    return [_run_to_summary(r) for r in runs]


def get_latest_for_paper(db: Session, paper_id: uuid.UUID) -> AnalysisRunOut:
    """Fetch the newest analysis run for one paper."""
    paper = _require_paper(db, paper_id)
    run = (
        db.query(AnalysisRun)
        .filter_by(paper_id=paper.id)
        .order_by(AnalysisRun.triggered_at.desc())
        .first()
    )
    if not run:
        raise HTTPException(status_code=404, detail="No analysis runs found for this paper")
    return _run_to_out(run)


def get_by_id(db: Session, run_id: int) -> AnalysisRunOut:
    """Fetch one analysis run by id."""
    run = db.get(AnalysisRun, run_id)
    if not run:
        raise HTTPException(status_code=404, detail="Analysis run not found")
    return _run_to_out(run)


def get_format_report(db: Session, run_id: int) -> FormatReportSchema:
    """Extract the format report payload for one analysis run."""
    run = db.get(AnalysisRun, run_id)
    if not run:
        raise HTTPException(status_code=404, detail="Analysis run not found")
    if not run.format_report:
        raise HTTPException(status_code=404, detail="No format report for this run")
    return FormatReportSchema.model_validate(run.format_report)


def get_reference_report(db: Session, run_id: int) -> ReferenceReportSchema:
    """Extract the reference report payload for one analysis run."""
    run = db.get(AnalysisRun, run_id)
    if not run:
        raise HTTPException(status_code=404, detail="Analysis run not found")
    if not run.reference_report:
        raise HTTPException(status_code=404, detail="No reference report for this run")
    return ReferenceReportSchema.model_validate(run.reference_report)


# ---------- Helpers ----------

def _load_paper_and_venue(db: Session, paper_id: uuid.UUID, venue_id: int) -> tuple[ReviewPaper, Venue]:
    """Load the paper and venue pair needed for a check run."""
    paper = db.get(ReviewPaper, paper_id)
    if not paper:
        raise HTTPException(status_code=404, detail="ReviewPaper not found")
    venue = db.get(Venue, venue_id)
    if not venue:
        raise HTTPException(status_code=404, detail="Venue not found")
    return paper, venue


def _require_paper(db: Session, paper_id: uuid.UUID) -> ReviewPaper:
    """Load a paper or raise a 404."""
    paper = db.get(ReviewPaper, paper_id)
    if not paper:
        raise HTTPException(status_code=404, detail="ReviewPaper not found")
    return paper
