from pydantic import BaseModel, field_validator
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
    authors: list[str]        # names of the paper's authors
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


class CreatePaperRequest(BaseModel):
    title: str
    overleaf_url: str = "https://www.overleaf.com"
    abstract: Optional[str] = None
    authors: list[str] = []

    @field_validator('overleaf_url')
    @classmethod
    def validate_overleaf_url(cls, v: str) -> str:
        if v and not v.startswith("https://www.overleaf.com"):
            raise ValueError("URL must be a valid Overleaf URL starting with https://www.overleaf.com")
        return v


class UpdatePaperStatusRequest(BaseModel):
    status: str  # 'draft' | 'waiting' | 'reviewing' | 'review_done' | 'published'

