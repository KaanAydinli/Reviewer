from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel


class UserBrief(BaseModel):
    id: UUID
    display_name: str
    email: str | None = None
    photo_url: str | None = None


class ReviewHeatmapItem(BaseModel):
    date: str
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
    average_score: float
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


class ReviewerStats(BaseModel):
    on_time: int
    missed: int
    pending: int


class ReviewerPerformancePeriodStats(BaseModel):
    assigned_count: int
    completed_count: int
    accepted_count: int
    rejected_count: int
    pending_count: int
    acceptance_rate: float
    rejection_rate: float
    on_time_count: int
    delayed_count: int
    on_time_rate: float
    delayed_rate: float
    average_score: float
    average_quality_score: float
    average_quantity_score: float
    average_timeliness_score: float


class ReviewerPerformanceStats(BaseModel):
    overall: ReviewerPerformancePeriodStats
    monthly: ReviewerPerformancePeriodStats
    yearly: ReviewerPerformancePeriodStats
