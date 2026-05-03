from __future__ import annotations

import logging
import uuid as _uuid

from fastapi import HTTPException
from sqlalchemy.orm import Session, joinedload

from ..database.models import (
    CitationStyle,
    FormatSpec,
    ReviewPaper,
    ReferenceSpec,
    ReferenceSpecAcceptedStyle,
    Template,
    Venue,
)
from ..schemas import (
    CitationStyleOut,
    FormatSpecIn,
    FormatSpecOut,
    ReferenceSpecIn,
    ReferenceSpecOut,
    VenueCopyRequest,
    VenueCustomRequest,
    VenueDetailOut,
    VenueFromTemplateConfirmRequest,
    VenueOut,
)

logger = logging.getLogger(__name__)


# ---------- Output converters ----------

def _format_spec_to_out(fs: FormatSpec) -> FormatSpecOut:
    return FormatSpecOut(
        id=fs.id,
        source_template_id=fs.source_template_id,
        created_at=fs.created_at,
        required_document_class=fs.required_document_class,
        required_class_options=fs.required_class_options,
        forbidden_class_options=fs.forbidden_class_options,
        allowed_class_options=fs.allowed_class_options,
        required_packages=fs.required_packages,
        forbidden_packages=fs.forbidden_packages,
        required_font_size_pt=fs.required_font_size_pt,
        required_column_count=fs.required_column_count,
        required_paper_size=fs.required_paper_size,
        min_pages=fs.min_pages,
        max_pages=fs.max_pages,
        min_words=fs.min_words,
        max_words=fs.max_words,
        min_abstract_words=fs.min_abstract_words,
        max_abstract_words=fs.max_abstract_words,
        word_count_target=fs.word_count_target,
        include_references_in_word_count=fs.include_references_in_word_count,
        include_appendices_in_word_count=fs.include_appendices_in_word_count,
        include_footnotes_in_word_count=fs.include_footnotes_in_word_count,
        title_required=fs.title_required,
        min_authors=fs.min_authors,
        required_sections=fs.required_sections,
        section_order=fs.section_order,
        allow_geometry_override=fs.allow_geometry_override,
        allow_margin_setlength=fs.allow_margin_setlength,
        allow_line_spacing_override=fs.allow_line_spacing_override,
        allow_negative_vspace=fs.allow_negative_vspace,
        allow_fontsize_override=fs.allow_fontsize_override,
        llm_inferred=fs.llm_inferred,
        llm_notes=fs.llm_notes,
    )


def _reference_spec_to_out(rs: ReferenceSpec) -> ReferenceSpecOut:
    return ReferenceSpecOut(
        id=rs.id,
        citation_ordering=rs.citation_ordering,
        verify_via_crossref=rs.verify_via_crossref,
        description=rs.description,
        accepted_bib_styles=rs.accepted_bib_styles or [],
        accepted_styles=[
            CitationStyleOut(
                id=link.citation_style.id,
                name=link.citation_style.name,
                slug=link.citation_style.slug,
                bib_names=[b.name for b in link.citation_style.bibliography_names],
            )
            for link in rs.accepted_styles
        ],
        created_at=rs.created_at,
    )


def _venue_to_out(v: Venue, lab_id: str | None = None) -> VenueOut:
    papers = v.papers or []
    if lab_id:
        lab_uuid = _to_uuid(lab_id)
        papers = [p for p in papers if p.lab_id == lab_uuid]
    return VenueOut(
        id=v.id,
        name=v.name,
        slug=v.slug,
        description=v.description,
        template_id=v.template_id,
        template_name=v.template.name if v.template else None,
        format_spec_id=v.format_spec_id,
        reference_spec_id=v.reference_spec_id,
        document_class=v.format_spec.required_document_class if v.format_spec else None,
        detected_bib_style=v.template.detected_bib_style if v.template else None,
        paper_count=len(papers),
        is_system=v.is_system,
        is_active=v.is_active,
        created_at=v.created_at,
    )


def _venue_to_detail_out(v: Venue) -> VenueDetailOut:
    return VenueDetailOut(
        **_venue_to_out(v).model_dump(),
        format_spec=_format_spec_to_out(v.format_spec) if v.format_spec else None,
        reference_spec=_reference_spec_to_out(v.reference_spec) if v.reference_spec else None,
    )


# ---------- Helpers ----------

def _create_format_spec(db: Session, body: FormatSpecIn, source_template_id: int | None = None) -> FormatSpec:
    fs = FormatSpec(
        source_template_id=source_template_id,
        required_document_class=body.required_document_class,
        required_class_options=body.required_class_options,
        forbidden_class_options=body.forbidden_class_options,
        allowed_class_options=body.allowed_class_options,
        required_packages=body.required_packages,
        forbidden_packages=body.forbidden_packages,
        required_font_size_pt=body.required_font_size_pt,
        required_column_count=body.required_column_count,
        required_paper_size=body.required_paper_size,
        min_pages=body.min_pages,
        max_pages=body.max_pages,
        min_words=body.min_words,
        max_words=body.max_words,
        min_abstract_words=body.min_abstract_words,
        max_abstract_words=body.max_abstract_words,
        word_count_target=body.word_count_target,
        include_references_in_word_count=body.include_references_in_word_count,
        include_appendices_in_word_count=body.include_appendices_in_word_count,
        include_footnotes_in_word_count=body.include_footnotes_in_word_count,
        title_required=body.title_required,
        min_authors=body.min_authors,
        required_sections=body.required_sections,
        section_order=body.section_order,
        allow_geometry_override=body.allow_geometry_override,
        allow_margin_setlength=body.allow_margin_setlength,
        allow_line_spacing_override=body.allow_line_spacing_override,
        allow_negative_vspace=body.allow_negative_vspace,
        allow_fontsize_override=body.allow_fontsize_override,
        llm_inferred=body.llm_inferred,
        llm_notes=body.llm_notes,
    )
    db.add(fs)
    db.flush()
    return fs


def _create_reference_spec(db: Session, body: ReferenceSpecIn) -> ReferenceSpec:
    rs = ReferenceSpec(
        citation_ordering=body.citation_ordering,
        verify_via_crossref=body.verify_via_crossref,
        description=body.description,
        accepted_bib_styles=body.accepted_bib_styles or None,
    )
    db.add(rs)
    db.flush()

    for style_id in body.accepted_style_ids:
        if not db.get(CitationStyle, style_id):
            raise HTTPException(status_code=404, detail=f"Citation style {style_id} not found")
        db.add(ReferenceSpecAcceptedStyle(reference_spec_id=rs.id, citation_style_id=style_id))

    return rs


# ---------- Service functions ----------

def _to_uuid(val: str | None) -> _uuid.UUID | None:
    try:
        return _uuid.UUID(val) if val else None
    except ValueError:
        return None


def get_all(db: Session, lab_id: str | None = None) -> list[VenueOut]:
    q = db.query(Venue).filter_by(is_active=True)
    if lab_id is not None:
        lab_uuid = _to_uuid(lab_id)
        q = q.filter((Venue.is_system == True) | (Venue.lab_id == lab_uuid))  # noqa: E712
    q = q.options(joinedload(Venue.template), joinedload(Venue.format_spec), joinedload(Venue.papers))
    venues = q.order_by(Venue.name).all()
    return [_venue_to_out(v, lab_id=lab_id) for v in venues]


def get_by_id(db: Session, venue_id: int) -> VenueDetailOut:
    venue = db.get(Venue, venue_id)
    if not venue:
        raise HTTPException(status_code=404, detail="Venue not found")
    return _venue_to_detail_out(venue)


def delete(db: Session, venue_id: int) -> None:
    venue = db.get(Venue, venue_id)
    if not venue:
        raise HTTPException(status_code=404, detail="Venue not found")

    linked_papers = db.query(ReviewPaper).filter_by(venue_id=venue_id).all()
    if linked_papers:
        titles = ", ".join(p.title or f"Paper #{p.id}" for p in linked_papers)
        raise HTTPException(
            status_code=409,
            detail=f"Cannot delete: the following paper(s) are connected — {titles}.",
        )

    format_spec = venue.format_spec
    reference_spec = venue.reference_spec
    db.delete(venue)
    db.flush()
    if format_spec:
        db.delete(format_spec)
    if reference_spec:
        db.delete(reference_spec)
    db.commit()


def create_custom(db: Session, body: VenueCustomRequest, created_by: int | None = None) -> VenueDetailOut:
    lab_uuid = _to_uuid(body.lab_id)
    q = db.query(Venue).filter_by(slug=body.slug)
    q = q.filter_by(lab_id=lab_uuid) if lab_uuid else q.filter_by(is_system=True)
    if q.first():
        raise HTTPException(status_code=409, detail="A venue with this slug already exists in this lab")

    fs = _create_format_spec(db, body.format_spec)
    rs = _create_reference_spec(db, body.reference_spec)

    venue = Venue(
        name=body.name,
        slug=body.slug,
        description=body.description,
        lab_id=_to_uuid(body.lab_id),
        format_spec_id=fs.id,
        reference_spec_id=rs.id,
        created_by=created_by,
    )
    db.add(venue)
    db.commit()
    db.refresh(venue)
    return _venue_to_detail_out(venue)


def create_from_template(db: Session, body: VenueFromTemplateConfirmRequest, created_by: int | None = None) -> VenueDetailOut:
    lab_uuid = _to_uuid(body.lab_id)
    q = db.query(Venue).filter_by(slug=body.slug)
    q = q.filter_by(lab_id=lab_uuid) if lab_uuid else q.filter_by(is_system=True)
    if q.first():
        raise HTTPException(status_code=409, detail="A venue with this slug already exists in this lab")

    fs = _create_format_spec(db, body.format_spec, source_template_id=body.template_id)
    rs = _create_reference_spec(db, body.reference_spec)

    description = body.description
    if not description:
        description = _try_generate_description(db, body.template_id)

    venue = Venue(
        name=body.name,
        slug=body.slug,
        description=description,
        lab_id=_to_uuid(body.lab_id),
        template_id=body.template_id,
        format_spec_id=fs.id,
        reference_spec_id=rs.id,
        created_by=created_by,
    )
    db.add(venue)
    db.commit()
    db.refresh(venue)
    return _venue_to_detail_out(venue)


def generate_description(db: Session, venue_id: int) -> VenueDetailOut:
    venue = db.get(Venue, venue_id)
    if not venue:
        raise HTTPException(status_code=404, detail="Venue not found")
    if not venue.template_id:
        raise HTTPException(status_code=422, detail="Venue has no associated template to generate a description from")

    description = _try_generate_description(db, venue.template_id)
    if not description:
        raise HTTPException(status_code=502, detail="Could not generate a description — LLM call failed")

    venue.description = description
    db.commit()
    db.refresh(venue)
    return _venue_to_detail_out(venue)


def _try_generate_description(db: Session, template_id: int) -> str | None:
    try:
        from ..services.template_service import _load_project_result
        from ..template_enhancer.venue_description_generator import VenueDescriptionGenerator

        template = db.get(Template, template_id)
        if not template:
            return None

        result = _load_project_result(template, db=db, main_file=template.main_file or None)
        if not result.success or not result.project:
            return None

        return VenueDescriptionGenerator().generate_from_project(result.project)
    except Exception as exc:
        logger.warning("Venue description generation failed (template_id=%s): %s", template_id, exc)
        return None


def copy(db: Session, venue_id: int, body: VenueCopyRequest) -> VenueDetailOut:
    source = db.get(Venue, venue_id)
    if not source:
        raise HTTPException(status_code=404, detail="Venue not found")
    if db.query(Venue).filter_by(slug=body.slug, lab_id=source.lab_id).first():
        raise HTTPException(status_code=409, detail="A venue with this slug already exists in this lab")

    new_fs_id = None
    if source.format_spec:
        src = source.format_spec
        new_fs = FormatSpec(
            source_template_id=src.source_template_id,
            required_document_class=src.required_document_class,
            required_class_options=src.required_class_options,
            forbidden_class_options=src.forbidden_class_options,
            allowed_class_options=src.allowed_class_options,
            required_packages=src.required_packages,
            forbidden_packages=src.forbidden_packages,
            required_font_size_pt=src.required_font_size_pt,
            required_column_count=src.required_column_count,
            required_paper_size=src.required_paper_size,
            min_pages=src.min_pages,
            max_pages=src.max_pages,
            min_words=src.min_words,
            max_words=src.max_words,
            min_abstract_words=src.min_abstract_words,
            max_abstract_words=src.max_abstract_words,
            word_count_target=src.word_count_target,
            include_references_in_word_count=src.include_references_in_word_count,
            include_appendices_in_word_count=src.include_appendices_in_word_count,
            include_footnotes_in_word_count=src.include_footnotes_in_word_count,
            title_required=src.title_required,
            min_authors=src.min_authors,
            required_sections=list(src.required_sections) if src.required_sections else None,
            section_order=list(src.section_order) if src.section_order else None,
            allow_geometry_override=src.allow_geometry_override,
            allow_margin_setlength=src.allow_margin_setlength,
            allow_line_spacing_override=src.allow_line_spacing_override,
            allow_negative_vspace=src.allow_negative_vspace,
            allow_fontsize_override=src.allow_fontsize_override,
            llm_inferred=list(src.llm_inferred) if src.llm_inferred else None,
            llm_notes=list(src.llm_notes) if src.llm_notes else None,
        )
        db.add(new_fs)
        db.flush()
        new_fs_id = new_fs.id

    new_rs_id = None
    if source.reference_spec:
        src_rs = source.reference_spec
        new_rs = ReferenceSpec(
            citation_ordering=src_rs.citation_ordering,
            verify_via_crossref=src_rs.verify_via_crossref,
            description=src_rs.description,
            accepted_bib_styles=list(src_rs.accepted_bib_styles) if src_rs.accepted_bib_styles else None,
        )
        db.add(new_rs)
        db.flush()
        for link in src_rs.accepted_styles:
            db.add(ReferenceSpecAcceptedStyle(reference_spec_id=new_rs.id, citation_style_id=link.citation_style_id))
        new_rs_id = new_rs.id

    new_venue = Venue(
        name=body.name,
        slug=body.slug,
        description=source.description,
        template_id=source.template_id,
        format_spec_id=new_fs_id,
        reference_spec_id=new_rs_id,
    )
    db.add(new_venue)
    db.commit()
    db.refresh(new_venue)
    return _venue_to_detail_out(new_venue)


def update_format_spec(db: Session, venue_id: int, body: FormatSpecIn) -> FormatSpecOut:
    venue = db.get(Venue, venue_id)
    if not venue:
        raise HTTPException(status_code=404, detail="Venue not found")
    if not venue.format_spec:
        raise HTTPException(status_code=404, detail="Venue has no format spec")

    fs = venue.format_spec
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(fs, field, value)

    db.commit()
    db.refresh(fs)
    return _format_spec_to_out(fs)


def update_reference_spec(db: Session, venue_id: int, body: ReferenceSpecIn) -> ReferenceSpecOut:
    venue = db.get(Venue, venue_id)
    if not venue:
        raise HTTPException(status_code=404, detail="Venue not found")
    if not venue.reference_spec:
        raise HTTPException(status_code=404, detail="Venue has no reference spec")

    rs = venue.reference_spec
    rs.citation_ordering = body.citation_ordering
    rs.verify_via_crossref = body.verify_via_crossref
    rs.description = body.description
    rs.accepted_bib_styles = body.accepted_bib_styles or None

    # Replace accepted styles
    db.query(ReferenceSpecAcceptedStyle).filter_by(reference_spec_id=rs.id).delete()
    for style_id in body.accepted_style_ids:
        if not db.get(CitationStyle, style_id):
            raise HTTPException(status_code=404, detail=f"Citation style {style_id} not found")
        db.add(ReferenceSpecAcceptedStyle(reference_spec_id=rs.id, citation_style_id=style_id))

    db.commit()
    db.refresh(rs)
    return _reference_spec_to_out(rs)
