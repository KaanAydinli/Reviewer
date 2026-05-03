from __future__ import annotations

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ..database.models import BibliographyName, CitationStyle
from ..schemas import CitationStyleCreateRequest, CitationStyleOut


# ---------- Output converters ----------

def _to_out(style: CitationStyle) -> CitationStyleOut:
    """Convert a CitationStyle row into the API response shape."""
    return CitationStyleOut(
        id=style.id,
        name=style.name,
        slug=style.slug,
        bib_names=[b.name for b in style.bibliography_names],
    )


# ---------- Service functions ----------

def get_all(db: Session) -> list[CitationStyleOut]:
    """List citation styles alphabetically."""
    styles = db.query(CitationStyle).order_by(CitationStyle.name).all()
    return [_to_out(s) for s in styles]


def get_by_id(db: Session, style_id: int) -> CitationStyleOut:
    """Fetch one citation style by id."""
    style = db.get(CitationStyle, style_id)
    if not style:
        raise HTTPException(status_code=404, detail="Citation style not found")
    return _to_out(style)


def create(db: Session, body: CitationStyleCreateRequest) -> CitationStyleOut:
    """Create a citation style and its accepted bibliography section names."""
    if db.query(CitationStyle).filter_by(slug=body.slug).first():
        raise HTTPException(status_code=409, detail="A citation style with this name already exists")

    style = CitationStyle(name=body.name, slug=body.slug)
    db.add(style)
    db.flush()

    for name in body.bib_names:
        db.add(BibliographyName(citation_style_id=style.id, name=name))

    db.commit()
    db.refresh(style)
    return _to_out(style)
