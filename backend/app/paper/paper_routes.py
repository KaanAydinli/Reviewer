from fastapi import APIRouter, HTTPException
from typing import List
from .paper_schema import Paper, PaperStatusTransitionRequest
from .paper_service import (
    get_all_papers,
    get_paper,
    update_paper_status
)

router = APIRouter(
    prefix="/papers",
    tags=["papers"]
)

@router.get("/", response_model=List[Paper])
def list_papers():
    return get_all_papers()

@router.get("/{paper_id}", response_model=Paper)
def retrieve_paper(paper_id: str):
    paper = get_paper(paper_id)
    if not paper:
        raise HTTPException(status_code=404, detail="Paper not found")
    return paper

@router.patch("/{paper_id}/status", response_model=Paper)
def change_paper_status(paper_id: str, request: PaperStatusTransitionRequest):
    try:
        updated_paper = update_paper_status(paper_id, request.new_status, request.user_role)
        return updated_paper
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
