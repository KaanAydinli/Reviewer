from pydantic import BaseModel, Field, field_validator
from typing import Optional, Literal
from datetime import datetime
import uuid


class MainPaperRecord(BaseModel):
    id: str
    title: str
    created_by: str
    lab_id: int
    created_at: Optional[datetime] = None


class PaperSubmissionBase(BaseModel):
    main_paper_id: str
    venue_id: int
    lab_id: int
    overleaf_url: str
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


class ReviewerRequestBase(BaseModel):
    type: Literal["decline", "reschedule"]
    reason: str
    requested_date: Optional[str] = None


class ReviewerRequestCreate(ReviewerRequestBase):
    pass


class ReviewerRequestOut(ReviewerRequestBase):
    reviewer_info: ReviewerInfo
    status: Literal["pending", "approved", "rejected"]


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


class PaperPipelineStep(BaseModel):
    id: str
    label: str
    kind: Literal["base", "custom"]
    enabled: bool = True
    allow_reorder: bool = False
    allow_skip: bool = False
    requires_confirmation_on_repeat: bool = False


class PaperPipelineBranch(BaseModel):
    id: str
    name: str
    venue: str
    deadline_date: Optional[str] = None
    based_on_branch_id: Optional[str] = None
    steps: list[PaperPipelineStep]
    current_step_id: str
    completed_step_ids: list[str] = []
    closed: bool = False


class PaperPipelineState(BaseModel):
    active_branch_id: str
    branches: list[PaperPipelineBranch]
    steps: list[PaperPipelineStep]
    current_step_id: str
    completed_step_ids: list[str] = []
    loop_count: int = 0
    pending_confirmation_message: Optional[str] = None


class PaperOut(BaseModel):
    id: str
    main_paper_id: Optional[str] = None
    venue_id: Optional[int] = None
    lab_id: Optional[int] = None
    title: Optional[str] = None
    status: str  # submission/workflow status on top of paper_analysis source of truth
    overleaf_url: str
    abstract: Optional[str] = None
    word_count: Optional[int] = None
    page_count: Optional[int] = None
    citation_style: Optional[str] = None
    is_converted: bool = False
    deadline: Optional[datetime] = None
    author_ids: list[str] = []
    authors: list[str]        # names of the paper's authors
    reviewer_count: int
    reviewers: list[ReviewerInfo]
    declined_reviewers: list[ReviewerInfo] = []
    requests: list[ReviewerRequestOut] = []
    author_submission_request: Optional[AuthorSubmissionRequestOut] = None
    deadline_date: Optional[str] = None
    pipeline: PaperPipelineState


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


class ResolveAuthorSubmissionRequest(BaseModel):
    accept: bool


class ReviewerCompletionRequest(BaseModel):
    completed: bool = True


class CreatePaperRequest(BaseModel):
    main_paper_id: Optional[str] = None
    venue_id: Optional[int] = None
    lab_id: Optional[int] = None
    title: str
    overleaf_url: str = "https://www.overleaf.com"
    abstract: Optional[str] = None
    author_ids: list[str] = []
    authors: list[str] = []

    @field_validator('overleaf_url')
    @classmethod
    def validate_overleaf_url(cls, v: str) -> str:
        if v and not v.startswith("https://www.overleaf.com"):
            raise ValueError("URL must be a valid Overleaf URL starting with https://www.overleaf.com")
        return v


class UpdatePaperStatusRequest(BaseModel):
    status: str  # 'draft' | 'waiting' | 'reviewing' | 'review_done' | 'published'


class UpdatePaperPipelineRequest(BaseModel):
    step_order: list[str]
    branch_id: Optional[str] = None


class MarkPipelineStepRequest(BaseModel):
    branch_id: Optional[str] = None
    step_id: str
    action: Literal["complete", "skip"]
    confirm_repeat: bool = False
    confirm_skip: bool = False


class CreateVenueBranchRequest(BaseModel):
    venue: str
    deadline_date: Optional[str] = None
    branch_name: Optional[str] = None


class UpdatePipelineBranchRequest(BaseModel):
    branch_name: str


class ClosePipelineBranchRequest(BaseModel):
    confirm: bool = False


class SwitchPipelineBranchRequest(BaseModel):
    branch_id: str


class NormalizePipelinesResponse(BaseModel):
    status: Literal["ok"] = "ok"
    normalized_paper_count: int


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


class PaperSubmissionOut(PaperOut):
    pass
