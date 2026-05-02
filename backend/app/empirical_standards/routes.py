"""HTTP layer for the empirical-standards quality checklist."""
from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends

from app.auth.auth_model import User
from app.auth.dependencies import get_current_user

from . import service
from .schema import (
    ChecklistOut,
    SelectStandardsRequest,
    StandardOut,
    UpdateAnswersRequest,
)


router = APIRouter(tags=["empirical-standards"])


@router.get("/empirical-standards", response_model=list[StandardOut])
def list_standards(
    _user: User = Depends(get_current_user),
) -> list[StandardOut]:
    return service.list_standards()


@router.get(
    "/papers/{paper_id}/quality-checklist", response_model=ChecklistOut
)
def get_checklist(
    paper_id: UUID, current_user: User = Depends(get_current_user)
) -> ChecklistOut:
    return service.get_checklist(str(paper_id), current_user)


@router.post(
    "/papers/{paper_id}/quality-checklist/select", response_model=ChecklistOut
)
def select_standards(
    paper_id: UUID,
    body: SelectStandardsRequest,
    current_user: User = Depends(get_current_user),
) -> ChecklistOut:
    return service.select_standards(
        str(paper_id),
        current_user,
        standard_ids=[str(sid) for sid in body.standard_ids],
    )


@router.post(
    "/papers/{paper_id}/quality-checklist/answers", response_model=ChecklistOut
)
def update_answers(
    paper_id: UUID,
    body: UpdateAnswersRequest,
    current_user: User = Depends(get_current_user),
) -> ChecklistOut:
    return service.update_answers(
        str(paper_id),
        current_user,
        answers=[a.model_dump() for a in body.answers],
    )


@router.post(
    "/papers/{paper_id}/quality-checklist/ai-fill", response_model=ChecklistOut
)
def trigger_ai_fill(
    paper_id: UUID, current_user: User = Depends(get_current_user)
) -> ChecklistOut:
    return service.trigger_ai_fill(str(paper_id), current_user)
