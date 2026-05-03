from __future__ import annotations

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ..database.models import ReferenceSpec
from ..schemas import CitationStyleOut, ReferenceSpecOut


def get_all(db: Session, lab_id: str | None = None) -> list[ReferenceSpecOut]:
    q = db.query(ReferenceSpec)
    if lab_id is not None:
        q = q.filter_by(lab_id=lab_id)
    return [_to_out(s) for s in q.order_by(ReferenceSpec.id).all()]


def get_by_id(db: Session, spec_id: int) -> ReferenceSpecOut:
    spec = db.query(ReferenceSpec).filter_by(id=spec_id).first()
    if not spec:
        raise HTTPException(status_code=404, detail="Reference spec not found")
    return _to_out(spec)


def _to_out(spec: ReferenceSpec) -> ReferenceSpecOut:
    accepted = [
        CitationStyleOut(
            id=link.citation_style.id,
            name=link.citation_style.name,
            slug=link.citation_style.slug,
            bib_names=[b.name for b in link.citation_style.bibliography_names],
        )
        for link in spec.accepted_styles
    ]
    return ReferenceSpecOut(
        id=spec.id,
        citation_ordering=spec.citation_ordering,
        verify_via_crossref=spec.verify_via_crossref,
        description=spec.description,
        accepted_styles=accepted,
        accepted_bib_styles=spec.accepted_bib_styles or [],
        created_at=spec.created_at,
    )
