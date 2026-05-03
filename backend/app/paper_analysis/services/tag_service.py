from __future__ import annotations

import uuid

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ..database.models import PaperTag, ReviewPaper
from ..schemas import PaperTagAssignRequest, PaperTagCreateRequest, PaperTagOut


# ---------- Output converters ----------

def _to_out(tag: PaperTag) -> PaperTagOut:
    """Convert a PaperTag row into the API response shape."""
    return PaperTagOut(
        id=tag.id,
        name=tag.name,
        slug=tag.slug,
        description=tag.description,
        is_system=tag.is_system,
        created_at=tag.created_at,
    )


# ---------- Service functions ----------

def list_tags(db: Session) -> list[PaperTagOut]:
    """List tags in alphabetical order for selection UIs."""
    return [_to_out(t) for t in db.query(PaperTag).order_by(PaperTag.name).all()]


def create_tag(db: Session, body: PaperTagCreateRequest) -> PaperTagOut:
    """Create a new custom paper tag."""
    if db.query(PaperTag).filter_by(slug=body.slug).first():
        raise HTTPException(status_code=409, detail=f"Tag with slug '{body.slug}' already exists")
    tag = PaperTag(name=body.name, slug=body.slug, description=body.description)
    db.add(tag)
    db.commit()
    db.refresh(tag)
    return _to_out(tag)


def delete_tag(db: Session, tag_id: int) -> None:
    """Delete a non-system tag."""
    tag = db.get(PaperTag, tag_id)
    if not tag:
        raise HTTPException(status_code=404, detail="Tag not found")
    if tag.is_system:
        raise HTTPException(status_code=409, detail="System tags cannot be deleted")
    db.delete(tag)
    db.commit()


def set_paper_tag(db: Session, paper_id: uuid.UUID, body: PaperTagAssignRequest) -> PaperTagOut | None:
    """Assign or clear the tag associated with a paper."""
    paper = db.get(ReviewPaper, paper_id)
    if not paper:
        raise HTTPException(status_code=404, detail="Paper not found")

    if body.tag_id is not None and not db.get(PaperTag, body.tag_id):
        raise HTTPException(status_code=404, detail=f"Tag {body.tag_id} not found")

    paper.tag_id = body.tag_id
    db.commit()
    db.refresh(paper)
    return _to_out(paper.tag) if paper.tag else None
