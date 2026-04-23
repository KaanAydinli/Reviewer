from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.auth.auth_model import User
from app.auth.dependencies import get_current_user

from .database.base import get_session_factory
from .schemas import CitationStyleCreateRequest, CitationStyleOut, TemplateCreateRequest, TemplateExtractOut, TemplateOut
from .services import citation_style_service, template_service

router = APIRouter(prefix="/paper-analysis", tags=["paper-analysis"])


def get_db():
    factory = get_session_factory()
    db = factory()
    try:
        yield db
    finally:
        db.close()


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
def list_templates(db: Session = Depends(get_db)):
    return template_service.get_all(db)


@router.post("/templates", response_model=TemplateOut, status_code=201)
def create_template(
    body: TemplateCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return template_service.create(db, body, created_by=current_user.id)


@router.post("/templates/{template_id}/extract", response_model=TemplateExtractOut)
def extract_template(
    template_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return template_service.extract(db, template_id)
