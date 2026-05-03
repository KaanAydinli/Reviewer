from __future__ import annotations

import uuid
from typing import Optional

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.auth.auth_model import User
from app.auth.dependencies import get_current_user

from .database.base import get_session_factory
from .schemas import (
    AcceptInviteRequest,
    AnalysisPaperCreateRequest, AnalysisPaperMainFileCandidatesRequest, AnalysisPaperOut, AnalysisPaperUpdateRequest,
    AnalysisRunOut, AnalysisRunSummary,
    AnonymizeRequest, CitationStyleCreateRequest, CitationStyleOut,
    ConvertRequest, ConversionJobOut,
    FormatReportSchema, FormatSpecIn, FormatSpecOut,
    PaperParseOut,
    PaperRecommendationsOut, RecommendRequest,
    PaperTagAssignRequest, PaperTagCreateRequest, PaperTagOut,
    PostedCommentsOut,
    ReferenceReportSchema, ReferenceSpecIn, ReferenceSpecOut,
    RunAnalysisRequest, RunCheckRequest,
    TemplateBibStylesRequest, TemplateCreateRequest, TemplateCopyRequest, TemplateExtractOut, TemplateOut, TemplateRegisterRequest, TemplateRetryRequest,
    VenueCopyRequest, VenueCustomRequest, VenueDetailOut, VenueFromTemplateConfirmRequest, VenueOut,
)
from .services import analysis_service, citation_style_service, converter_service, format_spec_service, paper_service, parse_service, recommend_service, reference_spec_service, tag_service, template_service, venue_service

router = APIRouter(prefix="/paper-analysis", tags=["paper-analysis"])


def get_db():
    factory = get_session_factory()
    db = factory()
    try:
        yield db
    finally:
        db.close()


# ---------- Invite acceptance ----------

@router.post("/accept-invite", status_code=200)
def accept_invite(body: AcceptInviteRequest, _: User = Depends(get_current_user)):
    template_service._accept_invite_via_ai(body.invite_url)
    return {"accepted": True}


# ---------- Citation styles ----------

@router.get("/citation-styles", response_model=list[CitationStyleOut])
def list_citation_styles(db: Session = Depends(get_db)):
    return citation_style_service.get_all(db)


@router.get("/citation-styles/{style_id}", response_model=CitationStyleOut)
def get_citation_style(style_id: int, db: Session = Depends(get_db)):
    return citation_style_service.get_by_id(db, style_id)


@router.post("/citation-styles", response_model=CitationStyleOut, status_code=201)
def create_citation_style(
    body: CitationStyleCreateRequest,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return citation_style_service.create(db, body)


# ---------- Templates ----------

@router.get("/templates", response_model=list[TemplateOut])
def list_templates(lab_id: str | None = Query(None), db: Session = Depends(get_db)):
    return template_service.get_all(db, lab_id=lab_id)


@router.post("/templates", response_model=TemplateOut, status_code=201)
def create_template(
    body: TemplateCreateRequest,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return template_service.create(db, body)


@router.delete("/templates/{template_id}", status_code=204)
def delete_template(
    template_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    template_service.delete(db, template_id)


@router.post("/templates/register", response_model=TemplateExtractOut, status_code=201)
def register_template(
    body: TemplateRegisterRequest,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return template_service.register(db, body)


@router.post("/templates/{template_id}/retry", response_model=TemplateExtractOut)
def retry_template(
    template_id: int,
    body: TemplateRetryRequest = TemplateRetryRequest(),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return template_service.retry(db, template_id, body)


@router.post("/templates/{template_id}/copy", response_model=TemplateExtractOut, status_code=201)
def copy_template(
    template_id: int,
    body: TemplateCopyRequest,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return template_service.copy(db, template_id, body)


@router.put("/templates/{template_id}/bib-styles", response_model=TemplateOut)
def update_template_bib_styles(
    template_id: int,
    body: TemplateBibStylesRequest,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return template_service.update_bib_styles(db, template_id, body)


@router.put("/templates/{template_id}/spec", response_model=TemplateOut)
def update_template_spec(
    template_id: int,
    body: FormatSpecIn,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return template_service.update_spec(db, template_id, body)


@router.post("/templates/{template_id}/extract", response_model=TemplateExtractOut)
def extract_template(
    template_id: int,
    body: TemplateRetryRequest = TemplateRetryRequest(),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return template_service.extract(db, template_id, main_file=body.main_file)


@router.get("/templates/{template_id}/main-file-candidates", response_model=list[str])
def get_template_main_file_candidates(
    template_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return template_service.get_main_file_candidates(db, template_id)


# ---------- Format specs ----------

@router.get("/format-specs", response_model=list[FormatSpecOut])
def list_format_specs(lab_id: str | None = Query(default=None), db: Session = Depends(get_db)):
    return format_spec_service.get_all(db, lab_id=lab_id)


@router.get("/format-specs/{spec_id}", response_model=FormatSpecOut)
def get_format_spec(spec_id: int, db: Session = Depends(get_db)):
    return format_spec_service.get_by_id(db, spec_id)


# ---------- Reference specs ----------

@router.get("/reference-specs", response_model=list[ReferenceSpecOut])
def list_reference_specs(lab_id: str | None = Query(default=None), db: Session = Depends(get_db)):
    return reference_spec_service.get_all(db, lab_id=lab_id)


@router.get("/reference-specs/{spec_id}", response_model=ReferenceSpecOut)
def get_reference_spec(spec_id: int, db: Session = Depends(get_db)):
    return reference_spec_service.get_by_id(db, spec_id)


# ---------- Venues ----------

@router.get("/venues", response_model=list[VenueOut])
def list_venues(lab_id: str | None = Query(None), db: Session = Depends(get_db)):
    return venue_service.get_all(db, lab_id=lab_id)


@router.get("/venues/{venue_id}", response_model=VenueDetailOut)
def get_venue(venue_id: int, db: Session = Depends(get_db)):
    return venue_service.get_by_id(db, venue_id)


@router.delete("/venues/{venue_id}", status_code=204)
def delete_venue(
    venue_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    venue_service.delete(db, venue_id)


@router.post("/venues", response_model=VenueDetailOut, status_code=201)
def create_venue_custom(
    body: VenueCustomRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return venue_service.create_custom(db, body)


@router.post("/venues/from-template", response_model=VenueDetailOut, status_code=201)
def create_venue_from_template(
    body: VenueFromTemplateConfirmRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return venue_service.create_from_template(db, body)


@router.put("/venues/{venue_id}/format-spec", response_model=FormatSpecOut)
def update_format_spec(
    venue_id: int,
    body: FormatSpecIn,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return venue_service.update_format_spec(db, venue_id, body)


@router.put("/venues/{venue_id}/reference-spec", response_model=ReferenceSpecOut)
def update_reference_spec(
    venue_id: int,
    body: ReferenceSpecIn,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return venue_service.update_reference_spec(db, venue_id, body)


@router.post("/venues/{venue_id}/copy", response_model=VenueDetailOut, status_code=201)
def copy_venue(
    venue_id: int,
    body: VenueCopyRequest,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return venue_service.copy(db, venue_id, body)


@router.post("/venues/{venue_id}/generate-description", response_model=VenueDetailOut)
def generate_venue_description(
    venue_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return venue_service.generate_description(db, venue_id)


# ---------- Analysis runs ----------

@router.get("/papers", response_model=list[AnalysisPaperOut])
def list_papers(
    lab_id: str | None = Query(None),
    venue_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    return paper_service.get_all(db, lab_id=lab_id, venue_id=venue_id)


@router.post("/papers", response_model=AnalysisPaperOut, status_code=201)
def create_paper(
    body: AnalysisPaperCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return paper_service.create(db, body, created_by=current_user.id)


@router.post("/papers/main-file-candidates", response_model=list[str])
def get_paper_main_file_candidates(
    body: AnalysisPaperMainFileCandidatesRequest,
    _: User = Depends(get_current_user),
):
    return paper_service.get_main_file_candidates(
        overleaf_url=body.overleaf_url,
        overleaf_invite_url=body.overleaf_invite_url,
    )


@router.get("/papers/{paper_id}", response_model=AnalysisPaperOut)
def get_paper(paper_id: uuid.UUID, db: Session = Depends(get_db)):
    return paper_service.get_by_id(db, paper_id)


@router.get("/papers/{paper_id}/project-tex-files", response_model=list[str])
def get_paper_project_tex_files(
    paper_id: uuid.UUID,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return paper_service.get_project_tex_files(db, paper_id)


@router.post("/papers/{paper_id}/parse", response_model=PaperParseOut)
def parse_paper(
    paper_id: uuid.UUID,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return parse_service.parse_paper(db, paper_id)


@router.post("/papers/{paper_id}/recommend", response_model=PaperRecommendationsOut)
def recommend_paper(
    paper_id: uuid.UUID,
    body: RecommendRequest,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return recommend_service.recommend(db, paper_id, body.current_venue_id)


@router.patch("/papers/{paper_id}", response_model=AnalysisPaperOut)
def update_paper(
    paper_id: uuid.UUID,
    body: AnalysisPaperUpdateRequest,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return paper_service.update(db, paper_id, body)


@router.delete("/papers/{paper_id}", status_code=204)
def delete_paper(
    paper_id: uuid.UUID,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    paper_service.delete(db, paper_id)

@router.post("/papers/{paper_id}/analysis/run", response_model=AnalysisRunOut, status_code=201)
def run_analysis(
    paper_id: uuid.UUID,
    body: RunAnalysisRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return analysis_service.run_analysis(db, paper_id, body, triggered_by=current_user.id)


@router.post("/papers/{paper_id}/analysis/run-format-check", response_model=AnalysisRunOut, status_code=201)
def run_format_check(
    paper_id: uuid.UUID,
    body: RunCheckRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return analysis_service.run_format_check(db, paper_id, body, triggered_by=current_user.id)


@router.post("/papers/{paper_id}/analysis/run-reference-check", response_model=AnalysisRunOut, status_code=201)
def run_reference_check(
    paper_id: uuid.UUID,
    body: RunCheckRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return analysis_service.run_reference_check(db, paper_id, body, triggered_by=current_user.id)


@router.get("/papers/{paper_id}/analysis", response_model=list[AnalysisRunSummary])
def list_analysis_runs(paper_id: uuid.UUID, db: Session = Depends(get_db)):
    return analysis_service.get_all_for_paper(db, paper_id)


@router.get("/papers/{paper_id}/analysis/latest", response_model=AnalysisRunOut)
def get_latest_analysis(paper_id: uuid.UUID, db: Session = Depends(get_db)):
    return analysis_service.get_latest_for_paper(db, paper_id)


@router.get("/analysis/{run_id}", response_model=AnalysisRunOut)
def get_analysis_run(run_id: int, db: Session = Depends(get_db)):
    return analysis_service.get_by_id(db, run_id)


@router.get("/analysis/{run_id}/format-report", response_model=FormatReportSchema)
def get_format_report(run_id: int, db: Session = Depends(get_db)):
    return analysis_service.get_format_report(db, run_id)


@router.get("/analysis/{run_id}/reference-report", response_model=ReferenceReportSchema)
def get_reference_report(run_id: int, db: Session = Depends(get_db)):
    return analysis_service.get_reference_report(db, run_id)


@router.post("/analysis/{run_id}/post-reference-comments", response_model=PostedCommentsOut)
def post_reference_comments(
    run_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return analysis_service.post_reference_comments(db, run_id)


@router.post("/analysis/{run_id}/post-format-comments", response_model=PostedCommentsOut)
def post_format_comments(
    run_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return analysis_service.post_format_comments(db, run_id)


# ---------- Tags ----------

@router.get("/tags", response_model=list[PaperTagOut])
def list_tags(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    from .database.models import PaperTag
    return db.query(PaperTag).order_by(PaperTag.name).all()


@router.post("/tags", response_model=PaperTagOut, status_code=201)
def create_tag(
    body: CreateTagRequest,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    from .database.models import PaperTag
    import re
    slug = body.slug or re.sub(r"[^a-z0-9]+", "-", body.name.lower()).strip("-")
    tag = PaperTag(name=body.name, slug=slug, description=body.description, is_system=False)
    db.add(tag)
    db.commit()
    db.refresh(tag)
    return tag


@router.delete("/tags/{tag_id}", status_code=204, response_model=None)
def delete_tag(
    tag_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    from .database.models import PaperTag
    from fastapi import HTTPException as _HTTP
    tag = db.get(PaperTag, tag_id)
    if not tag:
        raise _HTTP(status_code=404, detail="Tag not found")
    if tag.is_system:
        raise _HTTP(status_code=403, detail="System tags cannot be deleted")
    db.delete(tag)
    db.commit()


# ---------- Recommendations ----------

@router.post("/papers/{paper_id}/recommend", response_model=PaperRecommendationsOut)
def recommend_paper(
    paper_id: uuid.UUID,
    body: RecommendRequest,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return recommend_service.recommend(db, paper_id, body.current_venue_id)


# ---------- Paper parse ----------

@router.get("/papers/{paper_id}/parse", response_model=PaperParseOut)
def get_paper_parse(
    paper_id: uuid.UUID,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return parse_service.parse_paper(db, paper_id)


# ---------- Conversion jobs ----------

@router.post("/papers/{paper_id}/convert", response_model=ConversionJobOut, status_code=201)
def convert_paper(
    paper_id: uuid.UUID,
    body: ConvertRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return converter_service.convert(db, paper_id, body, triggered_by=current_user.id)


@router.post("/papers/{paper_id}/anonymize", response_model=ConversionJobOut, status_code=201)
def anonymize_paper(
    paper_id: uuid.UUID,
    body: AnonymizeRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return converter_service.anonymize(db, paper_id, body, triggered_by=current_user.id)


@router.get("/papers/{paper_id}/conversions", response_model=list[ConversionJobOut])
def list_conversion_jobs(paper_id: uuid.UUID, db: Session = Depends(get_db)):
    return converter_service.get_all_for_paper(db, paper_id)


@router.get("/conversions/{job_id}", response_model=ConversionJobOut)
def get_conversion_job(job_id: int, db: Session = Depends(get_db)):
    return converter_service.get_by_id(db, job_id)


@router.get("/conversions/{job_id}/download")
def download_conversion_job_bundle(
    job_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    filename, bundle = converter_service.get_download_bundle(db, job_id)
    return StreamingResponse(
        iter([bundle]),
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


# ---------- Tags ----------

@router.get("/tags", response_model=list[PaperTagOut])
def list_paper_tags(db: Session = Depends(get_db)):
    return tag_service.list_tags(db)


@router.post("/tags", response_model=PaperTagOut, status_code=201)
def create_paper_tag(
    body: PaperTagCreateRequest,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return tag_service.create_tag(db, body)


@router.put("/papers/{paper_id}/tag", response_model=Optional[PaperTagOut])
def set_paper_tag(
    paper_id: uuid.UUID,
    body: PaperTagAssignRequest,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return tag_service.set_paper_tag(db, paper_id, body)


@router.delete("/tags/{tag_id}", status_code=204)
def delete_paper_tag(
    tag_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    tag_service.delete_tag(db, tag_id)
