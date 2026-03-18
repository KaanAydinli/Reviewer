from pydantic import BaseModel
from typing import Optional


class ReviewerInfo(BaseModel):
    id: str
    name: str
    avatar: str
    email: str


class PaperOut(BaseModel):
    id: str
    title: str
    status: str  # 'draft' | 'reviewing' | 'published'
    overleaf_url: str
    abstract: Optional[str] = None
    reviewer_count: int
    reviewers: list[ReviewerInfo]


class ReviewerStats(BaseModel):
    reviewer_id: str
    name: str
    avatar: str
    email: str
    active_paper_count: int
    papers: list[PaperOut]


class AssignReviewerRequest(BaseModel):
    reviewer_id: str
