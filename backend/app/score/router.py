from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends

from app.auth.auth_model import User
from app.auth.dependencies import get_current_user

from .schema import ReviewerPerformanceStats, ReviewerStats
from .service import (
    add_score,
    get_lab_activity,
    get_lab_activity_timeseries,
    get_lab_heatmap,
    get_lab_leaderboard,
    get_reviewer_performance_stats,
    get_reviewer_stats,
    get_user_role_timeseries,
    get_user_score,
)


router = APIRouter(prefix="/score", tags=["Score"])


@router.get("/lab/{lab_id}/user/{user_id}/timeseries-role")
def user_timeseries_role(
    lab_id: UUID,
    user_id: UUID,
    current_user: User = Depends(get_current_user),
):
    del current_user
    return get_user_role_timeseries(str(lab_id), str(user_id))


@router.get("/lab/{lab_id}/activity")
def lab_activity(
    lab_id: UUID,
    current_user: User = Depends(get_current_user),
):
    del current_user
    return get_lab_activity(str(lab_id))


@router.get("/lab/{lab_id}/heatmap")
def lab_heatmap(
    lab_id: UUID,
    current_user: User = Depends(get_current_user),
):
    del current_user
    return get_lab_heatmap(str(lab_id))


@router.get("/lab/{lab_id}/activity-timeseries")
def activity_timeseries(
    lab_id: UUID,
    current_user: User = Depends(get_current_user),
):
    del current_user
    return get_lab_activity_timeseries(str(lab_id))


@router.get("/lab/{lab_id}/reviewer/{user_id}/stats", response_model=ReviewerStats)
def reviewer_stats(
    lab_id: UUID,
    user_id: UUID,
    current_user: User = Depends(get_current_user),
):
    return get_reviewer_stats(str(lab_id), str(user_id), current_user)


@router.get(
    "/lab/{lab_id}/reviewer/{user_id}/performance",
    response_model=ReviewerPerformanceStats,
)
def reviewer_performance(
    lab_id: UUID,
    user_id: UUID,
    current_user: User = Depends(get_current_user),
):
    return get_reviewer_performance_stats(str(lab_id), str(user_id), current_user)


@router.post("/")
def create_score(lab_id: str, user_id: str, points: int, reason: str):
    return add_score(lab_id, user_id, points, reason)


@router.get("/lab/{lab_id}")
def lab_leaderboard(
    lab_id: UUID,
    current_user: User = Depends(get_current_user),
):
    del current_user
    return get_lab_leaderboard(str(lab_id))


@router.get("/{user_id}")
def user_score(
    user_id: UUID,
    current_user: User = Depends(get_current_user),
):
    del current_user
    return {"score": get_user_score(str(user_id))}
