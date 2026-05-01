from pydantic import BaseModel, Field, field_validator
from typing import Optional, Literal
from datetime import datetime
import uuid

PAPER_STATUS = Literal[
    "reviewer_assignment",
    "venue_decision",
    "in_review",
    "review_done",
    "accepted",
    "rejected",
    "change_required",
]

STAGE_ORDER = [
    "reviewer_assignment",
    "venue_decision",
    "in_review",
    "review_done",
    "accepted",
    "rejected",
    "change_required",
]


class MainPaperRecord(BaseModel):
    id: str
    title: str
    created_by: str
    lab_id: str | int
    created_at: Optional[datetime] = None


class PaperSubmissionBase(BaseModel):
    main_paper_id: str
    venue_id: int
    lab_id: str | int
    overleaf_url: str
    overleaf_invite_url: Optional[str] = None
    title: Optional[str] = None
    abstract: Optional[str] = None
    word_count: Optional[int] = None
    page_count: Optional[int] = None
    citation_style: Optional[str] = None
    is_converted: bool = False
    deadline: Optional[datetime] = None
    status: str


class ReviewerInfo(BaseModel):
    id: str
    name: str
    avatar: str
    email: str
    deadline: Optional[str] = None
    review_complete: bool = False


class PastRoundInfo(BaseModel):
    round: int
    reviewers: list[ReviewerInfo]


class ReviewerRequestBase(BaseModel):
    type: Literal["decline", "reschedule", "assignment"]
    reason: str
    requested_date: Optional[str] = None


class ReviewerRequestCreate(ReviewerRequestBase):
    pass


class ReviewerRequestOut(ReviewerRequestBase):
    reviewer_info: ReviewerInfo
    status: Literal["pending", "approved", "rejected", "accepted", "declined"]


class AuthorSubmissionRequestOut(BaseModel):
    requested_by_user_id: str
    requested_by_name: str
    status: Literal["pending", "approved", "rejected"]
    requested_at: datetime
    resolved_at: Optional[datetime] = None


class UserNotification(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    reviewer_id: str
    message: str
    paper_id: Optional[str] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)
    read: bool = False


class ReviewDoneChecklist(BaseModel):
    ai_review_done: bool = False
    reference_check_done: bool = False
    format_check_done: bool = False
    reviewer_review_done: bool = False


class PaperOut(BaseModel):
    id: str
    main_paper_id: Optional[str] = None
    venue_id: Optional[int] = None
    lab_id: Optional[str | int] = None
    title: Optional[str] = None
    status: PAPER_STATUS
    overleaf_url: str
    overleaf_invite_url: Optional[str] = None
    abstract: Optional[str] = None
    word_count: Optional[int] = None
    page_count: Optional[int] = None
    citation_style: Optional[str] = None
    is_converted: bool = False
    deadline: Optional[datetime] = None
    author_ids: list[str] = []
    authors: list[str]
    reviewer_count: int
    reviewers: list[ReviewerInfo]
    declined_reviewers: list[ReviewerInfo] = []
    requests: list[ReviewerRequestOut] = []
    author_submission_request: Optional[AuthorSubmissionRequestOut] = None
    deadline_date: Optional[str] = None
    response_deadline: Optional[str] = None
    review_done_checklist: ReviewDoneChecklist = ReviewDoneChecklist()
    round: int = 1
    past_round_reviewers: list[PastRoundInfo] = []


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
    response_deadline: Optional[str] = None

    @field_validator('deadline_date')
    @classmethod
    def validate_deadline_date(cls, v: str) -> str:
        try:
            datetime.strptime(v, "%Y-%m-%d")
        except ValueError as exc:
            raise ValueError("deadline_date must be in YYYY-MM-DD format") from exc
        return v


class SetResponseDeadlineRequest(BaseModel):
    response_deadline: str

    @field_validator('response_deadline')
    @classmethod
    def validate_response_deadline(cls, v: str) -> str:
        try:
            datetime.strptime(v, "%Y-%m-%d")
        except ValueError as exc:
            raise ValueError("response_deadline must be in YYYY-MM-DD format") from exc
        return v


class ResolveReviewerRequest(BaseModel):
    accept: bool


class AssignmentResponseRequest(BaseModel):
    accept: bool
    reason: Optional[str] = None


class ResolveAuthorSubmissionRequest(BaseModel):
    accept: bool


class ReviewerCompletionRequest(BaseModel):
    completed: bool = True


class RoundOutcomeRequest(BaseModel):
    decision: Literal["accepted", "rejected", "change_required"]
    venue: Optional[str] = None


class CreatePaperRequest(BaseModel):
    main_paper_id: Optional[str] = None
    venue_id: Optional[int] = None
    lab_id: Optional[str | int] = None
    title: str
    overleaf_url: str
    overleaf_invite_url: str
    author_ids: list[str] = []
    authors: list[str] = []

    @field_validator('overleaf_url')
    @classmethod
    def validate_overleaf_url(cls, v: str) -> str:
        if v and "overleaf.com" not in v:
            raise ValueError("URL must be a valid Overleaf URL (overleaf.com)")
        return v

    @field_validator('overleaf_invite_url')
    @classmethod
    def validate_overleaf_invite_url(cls, v: str) -> str:
        if v and "overleaf.com" not in v:
            raise ValueError("Invite URL must be a valid Overleaf URL (overleaf.com)")
        return v


class UpdatePaperStatusRequest(BaseModel):
    status: PAPER_STATUS


class SetVenueRequest(BaseModel):
    venue_id: int


class SubmissionDecisionRequest(BaseModel):
    decision: Literal["accepted", "rejected", "change_required"]


class CalendarEvent(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    title: str
    date: str
    type: Literal["paper_deadline", "review_deadline", "response_deadline", "review_start", "conference", "meeting", "workshop", "other", "custom"]
    color: str
    paper_id: Optional[str] = None
    reviewer_id: Optional[str] = None
    description: Optional[str] = None
    range_start: Optional[str] = None


class CreateCalendarEventRequest(BaseModel):
    title: str
    date: str
    type: Literal["paper_deadline", "review_deadline", "response_deadline", "review_start", "conference", "meeting", "workshop", "other", "custom"] = "custom"
    color: str = "#22c55e"
    paper_id: Optional[str] = None
    reviewer_id: Optional[str] = None
    description: Optional[str] = None
    range_start: Optional[str] = None


class PaperSubmissionOut(PaperOut):
    pass
