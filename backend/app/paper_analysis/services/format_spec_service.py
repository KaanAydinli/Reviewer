from __future__ import annotations

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ..database.models import FormatSpec
from ..schemas import FormatSpecOut


# ---------- Service functions ----------

def get_all(db: Session, lab_id: str | None = None) -> list[FormatSpecOut]:
    """List format specs, optionally scoped to one lab."""
    q = db.query(FormatSpec)
    if lab_id is not None:
        q = q.filter_by(lab_id=lab_id)
    return [_to_out(s) for s in q.order_by(FormatSpec.id).all()]


def get_by_id(db: Session, spec_id: int) -> FormatSpecOut:
    """Fetch one format spec by id."""
    spec = db.query(FormatSpec).filter_by(id=spec_id).first()
    if not spec:
        raise HTTPException(status_code=404, detail="Format spec not found")
    return _to_out(spec)


# ---------- Output converters ----------

def _to_out(spec: FormatSpec) -> FormatSpecOut:
    """Convert a FormatSpec row into the API response shape."""
    return FormatSpecOut(
        id=spec.id,
        source_template_id=spec.source_template_id,
        required_document_class=spec.required_document_class,
        required_class_options=spec.required_class_options,
        forbidden_class_options=spec.forbidden_class_options,
        allowed_class_options=spec.allowed_class_options,
        required_packages=spec.required_packages,
        forbidden_packages=spec.forbidden_packages,
        required_font_size_pt=spec.required_font_size_pt,
        required_column_count=spec.required_column_count,
        required_paper_size=spec.required_paper_size,
        min_pages=spec.min_pages,
        max_pages=spec.max_pages,
        min_words=spec.min_words,
        max_words=spec.max_words,
        min_abstract_words=spec.min_abstract_words,
        max_abstract_words=spec.max_abstract_words,
        word_count_target=spec.word_count_target,
        include_references_in_word_count=spec.include_references_in_word_count,
        include_appendices_in_word_count=spec.include_appendices_in_word_count,
        include_footnotes_in_word_count=spec.include_footnotes_in_word_count,
        title_required=spec.title_required,
        min_authors=spec.min_authors,
        required_sections=spec.required_sections,
        section_order=spec.section_order,
        allow_geometry_override=spec.allow_geometry_override,
        allow_margin_setlength=spec.allow_margin_setlength,
        allow_line_spacing_override=spec.allow_line_spacing_override,
        allow_negative_vspace=spec.allow_negative_vspace,
        allow_fontsize_override=spec.allow_fontsize_override,
        llm_inferred=spec.llm_inferred,
        llm_notes=spec.llm_notes,
        created_at=spec.created_at,
    )
