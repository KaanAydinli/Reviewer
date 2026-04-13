from pydantic import BaseModel, Field, field_validator
from typing import Optional, Literal
from datetime import datetime
import uuid


class ReviewerInfo(BaseModel):
    id: str
    name: str
    avatar: str
    email: str


class ReviewerRequestBase(BaseModel):
    type: Literal["decline", "reschedule"]
    reason: str
    requested_date: Optional[str] = None


class ReviewerRequestCreate(ReviewerRequestBase):
    pass


class ReviewerRequestOut(ReviewerRequestBase):
    reviewer_info: ReviewerInfo
    status: Literal["pending", "approved", "rejected"]


class UserNotification(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    reviewer_id: str
    message: str
    paper_id: Optional[str] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)
    read: bool = False


class PaperOut(BaseModel):
    id: str
    title: str
    status: str  # 'draft' | 'reviewing' | 'published'
    overleaf_url: str
    abstract: Optional[str] = None
    authors: list[str]        # names of the paper's authors
    reviewer_count: int
    reviewers: list[ReviewerInfo]
    declined_reviewers: list[ReviewerInfo] = []
    requests: list[ReviewerRequestOut] = []
    deadline_date: Optional[str] = None


class ReviewerStats(BaseModel):
    reviewer_id: str
    name: str
    avatar: str
    email: str
    active_paper_count: int
    papers: list[PaperOut]


class AssignReviewerRequest(BaseModel):
    reviewer_id: str
    deadline_date: str

    @field_validator('deadline_date')
    @classmethod
    def validate_deadline_date(cls, v: str) -> str:
        try:
            datetime.strptime(v, "%Y-%m-%d")
        except ValueError as exc:
            raise ValueError("deadline_date must be in YYYY-MM-DD format") from exc
        return v


class ResolveReviewerRequest(BaseModel):
    accept: bool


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


class CalendarEvent(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    title: str
    date: str
    type: Literal["paper_deadline", "review_deadline", "review_start", "conference", "meeting", "workshop", "other", "custom"]
    color: str
    paper_id: Optional[str] = None
    reviewer_id: Optional[str] = None
    description: Optional[str] = None
    range_start: Optional[str] = None


class CreateCalendarEventRequest(BaseModel):
    title: str
    date: str
    type: Literal["paper_deadline", "review_deadline", "review_start", "conference", "meeting", "workshop", "other", "custom"] = "custom"
    color: str = "#22c55e"
    paper_id: Optional[str] = None
    reviewer_id: Optional[str] = None
    description: Optional[str] = None
    range_start: Optional[str] = None
