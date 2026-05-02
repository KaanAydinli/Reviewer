# score/router.py

from fastapi import APIRouter

from .service import add_score, get_user_score, get_lab_leaderboard,get_lab_activity,get_lab_activity_timeseries,get_user_role_timeseries,get_lab_heatmap,get_reviewer_stats,get_reviewer_performance_stats



router = APIRouter(prefix="/score", tags=["Score"])

@router.get("/lab/{lab_id}/user/{user_id}/timeseries-role")
def user_timeseries_role(lab_id: str, user_id: str):
    return get_user_role_timeseries(lab_id, user_id)

@router.get("/lab/{lab_id}/activity")
def lab_activity(lab_id: str):
    return get_lab_activity(lab_id)

@router.get("/lab/{lab_id}/heatmap")
def lab_heatmap(lab_id: str):
    return get_lab_heatmap(lab_id)

@router.get("/lab/{lab_id}/activity-timeseries")
def activity_timeseries(lab_id: str):
    return get_lab_activity_timeseries(lab_id)

@router.get("/lab/{lab_id}/reviewer/{user_id}/stats")
def reviewer_stats(lab_id: str, user_id: str):
    return get_reviewer_stats(lab_id, user_id)

@router.get("/lab/{lab_id}/reviewer/{user_id}/performance")
def reviewer_performance(lab_id: str, user_id: str):
    return get_reviewer_performance_stats(lab_id, user_id)

@router.post("/")
def create_score(lab_id: str, user_id: str, points: int, reason: str):
    return add_score(lab_id, user_id, points, reason)

@router.get("/lab/{lab_id}")
def lab_leaderboard(lab_id: str):
    return get_lab_leaderboard(lab_id)

@router.get("/{user_id}")
def user_score(user_id: str):
    return {"score": get_user_score(user_id)}


