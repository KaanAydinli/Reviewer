from __future__ import annotations

import uuid

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ..database.models import PaperTag, PaperTagAssignment, ReviewPaper
from ..schemas import PaperTagAssignRequest, PaperTagCreateRequest, PaperTagOut


def _to_out(tag: PaperTag) -> PaperTagOut:
    return PaperTagOut(
        id=tag.id,
        name=tag.name,
        slug=tag.slug,
        description=tag.description,
        is_system=tag.is_system,
        created_at=tag.created_at,
    )


def list_tags(db: Session) -> list[PaperTagOut]:
    return [_to_out(t) for t in db.query(PaperTag).order_by(PaperTag.name).all()]


def create_tag(db: Session, body: PaperTagCreateRequest) -> PaperTagOut:
    if db.query(PaperTag).filter_by(slug=body.slug).first():
        raise HTTPException(status_code=409, detail=f"Tag with slug '{body.slug}' already exists")
    tag = PaperTag(name=body.name, slug=body.slug, description=body.description)
    db.add(tag)
    db.commit()
    db.refresh(tag)
    return _to_out(tag)


def delete_tag(db: Session, tag_id: int) -> None:
    tag = db.get(PaperTag, tag_id)
    if not tag:
        raise HTTPException(status_code=404, detail="Tag not found")
    if tag.is_system:
        raise HTTPException(status_code=409, detail="System tags cannot be deleted")
    db.delete(tag)
    db.commit()


def set_paper_tags(db: Session, paper_id: uuid.UUID, body: PaperTagAssignRequest) -> list[PaperTagOut]:
    paper = db.get(ReviewPaper, paper_id)
    if not paper:
        raise HTTPException(status_code=404, detail="Paper not found")

    for tag_id in body.tag_ids:
        if not db.get(PaperTag, tag_id):
            raise HTTPException(status_code=404, detail=f"Tag {tag_id} not found")

    db.query(PaperTagAssignment).filter_by(paper_id=paper_id).delete()
    for tag_id in body.tag_ids:
        db.add(PaperTagAssignment(paper_id=paper_id, tag_id=tag_id))

    db.commit()
    db.refresh(paper)
    return [_to_out(a.tag) for a in paper.tag_assignments]
