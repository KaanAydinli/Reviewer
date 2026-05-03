"""Pydantic v2 request/response models for the Paper Review v2 API."""
from __future__ import annotations

from datetime import date, datetime
from typing import Any, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from .enums import (
    PaperStatus,
    ReviewerRequestStatus,
    ReviewerRequestType,
    ReviewerStatus,
)


class UserBrief(BaseModel):
    id: UUID
    display_name: str
    email: str | None = None
    photo_url: str | None = None


class ReviewerRequestOut(BaseModel):
    id: UUID
    type: ReviewerRequestType
    reason: str
    requested_date: date | None = None
    status: ReviewerRequestStatus
    created_at: datetime
    resolved_at: datetime | None = None


class ReviewerOut(BaseModel):
    id: UUID
    user: UserBrief
    status: ReviewerStatus
    deadline: date | None = None
    assigned_at: datetime
    completed_at: datetime | None = None
    reason_text: str | None = None
    round: int
    pending_request: ReviewerRequestOut | None = None


class PreviousRoundReviewerOut(BaseModel):
    paper_id: UUID
    round: int
    reviewer: UserBrief
    status: ReviewerStatus
    assigned_at: datetime
    completed_at: datetime | None = None


class PaperMetaOut(BaseModel):
    global_deadline: date | None = None
    venue: str | None = None
    tag: str | None = None
    paper_type: str | None = None
    citation_checked: bool = False
    ai_review_started_at: datetime | None = None
    ai_review_done_at: datetime | None = None
    ai_review_error: str | None = None
    checklist_state: dict[str, Any] = Field(default_factory=dict)


class UpdateMetaRequest(BaseModel):
    venue: str | None = None
    tag: str | None = None
    paper_type: str | None = None


class SetVenueRequest(BaseModel):
    venue_id: int


class PaperOut(BaseModel):
    id: UUID
    lab_id: UUID
    overleaf_url: str
    title: str
    status: PaperStatus
    round: int
    authors: list[UserBrief]
    reviewers: list[ReviewerOut]
    previous_round_reviewers: list[PreviousRoundReviewerOut] = Field(default_factory=list)
    meta: PaperMetaOut
    ai_suggestions: Optional[dict] = None
    paper_parse_cache: Optional[dict] = None
    citation_check_results: Optional[dict] = None
    venue_id: Optional[int] = None
    created_by: UUID
    created_at: datetime
    updated_at: datetime
    pending_request_count: int = 0


class CandidateOut(BaseModel):
    user: UserBrief
    active_count: int
    previous_rounds: list[int] = []


# -----------------------------
# Requests
# -----------------------------


class CreatePaperRequest(BaseModel):
    overleaf_url: str = Field(min_length=10, max_length=2048)
    overleaf_invite_url: str = Field(default="", max_length=2048)
    main_tex_path: str | None = Field(default=None, max_length=1024)
    lab_id: UUID

    @field_validator("overleaf_url")
    @classmethod
    def overleaf_only(cls, v: str) -> str:
        v = v.strip()
        low = v.lower()
        if not (low.startswith("http://") or low.startswith("https://")):
            raise ValueError("overleaf_url must be an http(s) URL")
        if "overleaf" not in low:
            raise ValueError("overleaf_url must point to an Overleaf project")
        return v


class AssignReviewersRequest(BaseModel):
    user_ids: list[UUID] = Field(min_length=1)
    deadline: date


class SetDeadlineRequest(BaseModel):
    deadline: date
    reviewer_id: UUID | None = None  # None ⇒ updates global deadline


class DeclineRequest(BaseModel):
    reason: str = Field(min_length=3, max_length=2000)


class RescheduleRequest(BaseModel):
    reason: str = Field(min_length=3, max_length=2000)
    requested_date: date


class ResolveRequestRequest(BaseModel):
    decision: Literal["APPROVE", "REJECT"]
    new_deadline: date | None = None

    @model_validator(mode="after")
    def deadline_required_for_approve(self) -> "ResolveRequestRequest":
        # new_deadline is required when approving a RESCHEDULE; the route
        # checks the request type. If approving a DECLINE, new_deadline is
        # ignored (so we accept either presence).
        return self


class RatingItem(BaseModel):
    reviewer_id: UUID  # paper_reviewers.id
    quality_score: int = Field(ge=1, le=5)  # Quality of comments
    quantity_score: int = Field(ge=1, le=5)  # Quantity of feedbacks
    timeliness_score: int = Field(ge=1, le=5)  # Timeliness of review
    reason_text: str | None = None

    @model_validator(mode="after")
    def reason_required(self) -> "RatingItem":
        if not (self.reason_text and self.reason_text.strip()):
            raise ValueError("reason_text is required for every rating")
        return self


class SubmitRatingsRequest(BaseModel):
    ratings: list[RatingItem] = Field(min_length=1)


class ChecklistRequest(BaseModel):
    checklist_state: dict[str, Any]
    complete: bool = False  # when true, transition to READY_TO_SUBMIT


class RestartRoundRequest(BaseModel):
    pass


class NotifyReviewersRequest(BaseModel):
    user_ids: list[UUID] = Field(default_factory=list)  # empty ⇒ all reviewers
    message: str | None = Field(default=None, max_length=2000)


class AddAuthorsRequest(BaseModel):
    user_ids: list[UUID] = Field(min_length=1)


# -----------------------------
# Activity
# -----------------------------


class ActivityOut(BaseModel):
    id: UUID
    paper_id: UUID
    lab_id: UUID
    actor_id: UUID | None = None
    event_type: str
    payload: dict[str, Any]
    created_at: datetime


# -----------------------------
# Review analytics
# -----------------------------


class ReviewHeatmapItem(BaseModel):
    date: str  # YYYY-MM-DD
    count: int


class ReviewerLeaderboardItem(BaseModel):
    user: UserBrief
    average_rating: float
    rating_count: int
    completed_review_count: int


class ReviewerRatingDetail(BaseModel):
    rating_id: UUID
    paper_id: UUID
    paper_title: str
    quality_score: int
    quantity_score: int
    timeliness_score: int
    average_score: float  # Average of the three scores
    reason_text: str | None = None
    rater: UserBrief | None = None
    round: int
    created_at: datetime


class ReviewerDetailOut(BaseModel):
    user: UserBrief
    average_rating: float
    rating_count: int
    completed_review_count: int
    ratings: list[ReviewerRatingDetail]


class ReviewerScoreTimeseriesItem(BaseModel):
    date: str
    average_rating: float
    rating_count: int


# -----------------------------
# Errors
# -----------------------------


class ConflictError(Exception):
    """Raised when a state transition fails because the expected
    precondition no longer holds (e.g. another request advanced the
    state first)."""


class ScrapeError(Exception):
    """Raised when the Overleaf scrape fails — paper creation still
    succeeds (with placeholder title), but the caller can surface a
    warning to the user."""


# Pydantic config — allow ORM-style attribute access from Supabase rows
class _ORMBase(BaseModel):
    model_config = ConfigDict(from_attributes=True)
