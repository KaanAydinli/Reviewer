"""HTTP layer for the Paper Review v2 API.

All routes depend on ``get_current_user`` for authentication and
delegate authorization + business logic to ``service``.
"""
from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends

from app.auth.auth_model import User
from app.auth.dependencies import get_current_user

from . import service
from .models import (
    ActivityOut,
    AddAuthorsRequest,
    AssignReviewersRequest,
    CandidateOut,
    ChecklistRequest,
    CreatePaperRequest,
    DeclineRequest,
    NotifyReviewersRequest,
    PaperOut,
    RescheduleRequest,
    ResolveRequestRequest,
    ReviewHeatmapItem,
    ReviewerDetailOut,
    ReviewerLeaderboardItem,
    ReviewerScoreTimeseriesItem,
    UpdateMetaRequest,
    SetDeadlineRequest,
    SetVenueRequest,
    SubmitRatingsRequest,
    UserBrief,
)


router = APIRouter(tags=["papers"])


# ---------------------------------------------------------------------------
# Papers
# ---------------------------------------------------------------------------


@router.post("/papers", response_model=PaperOut, status_code=201)
async def create_paper(
    body: CreatePaperRequest, current_user: User = Depends(get_current_user)
) -> PaperOut:
    return await service.create_paper(
        current_user,
        overleaf_url=body.overleaf_url,
        overleaf_invite_url=body.overleaf_invite_url,
        main_tex_path=body.main_tex_path,
        lab_id=str(body.lab_id),
    )


@router.get("/papers", response_model=list[PaperOut])
def list_papers(
    lab_id: UUID, current_user: User = Depends(get_current_user)
) -> list[PaperOut]:
    return service.list_papers(current_user, lab_id=str(lab_id))


@router.get("/papers/{paper_id}", response_model=PaperOut)
def get_paper(
    paper_id: UUID, current_user: User = Depends(get_current_user)
) -> PaperOut:
    return service.get_paper(str(paper_id), current_user)


@router.patch("/papers/{paper_id}/meta", response_model=PaperOut)
def update_paper_meta(
    paper_id: UUID,
    body: UpdateMetaRequest,
    current_user: User = Depends(get_current_user),
) -> PaperOut:
    return service.update_meta(str(paper_id), body, current_user)


@router.delete("/papers/{paper_id}", status_code=204, response_model=None)
def delete_paper(
    paper_id: UUID, current_user: User = Depends(get_current_user)
) -> None:
    service.delete_paper(str(paper_id), current_user)


@router.post("/papers/{paper_id}/archive", status_code=204, response_model=None)
def archive_paper(
    paper_id: UUID, current_user: User = Depends(get_current_user)
) -> None:
    service.archive_paper(str(paper_id), current_user)


@router.patch("/papers/{paper_id}/venue", response_model=PaperOut)
def set_paper_venue(
    paper_id: UUID, body: SetVenueRequest, current_user: User = Depends(get_current_user)
) -> PaperOut:
    return service.set_venue(str(paper_id), body.venue_id, current_user)


@router.patch("/papers/{paper_id}/meta", response_model=PaperOut)
def update_meta(
    paper_id: UUID, body: UpdateMetaRequest, current_user: User = Depends(get_current_user)
) -> PaperOut:
    return service.update_meta(str(paper_id), body, current_user)


@router.get(
    "/papers/{paper_id}/reviewer-candidates", response_model=list[CandidateOut]
)
def list_reviewer_candidates(
    paper_id: UUID, current_user: User = Depends(get_current_user)
) -> list[CandidateOut]:
    return service.list_reviewer_candidates(str(paper_id), current_user)


@router.get("/papers/{paper_id}/author-candidates", response_model=list[UserBrief])
def list_author_candidates(
    paper_id: UUID, current_user: User = Depends(get_current_user)
) -> list[UserBrief]:
    return service.list_author_candidates(str(paper_id), current_user)


@router.post("/papers/{paper_id}/authors", response_model=PaperOut)
def add_authors(
    paper_id: UUID,
    body: AddAuthorsRequest,
    current_user: User = Depends(get_current_user),
) -> PaperOut:
    return service.add_authors(
        str(paper_id), current_user, user_ids=[str(u) for u in body.user_ids]
    )


@router.delete("/papers/{paper_id}/authors/{author_id}", response_model=PaperOut)
def remove_author(
    paper_id: UUID,
    author_id: UUID,
    current_user: User = Depends(get_current_user),
) -> PaperOut:
    return service.remove_author(str(paper_id), str(author_id), current_user)


@router.post("/papers/{paper_id}/assign-reviewers", response_model=PaperOut)
def assign_reviewers(
    paper_id: UUID,
    body: AssignReviewersRequest,
    current_user: User = Depends(get_current_user),
) -> PaperOut:
    return service.assign_reviewers(
        str(paper_id),
        current_user,
        user_ids=[str(u) for u in body.user_ids],
        deadline=body.deadline,
    )


@router.delete("/papers/{paper_id}/reviewers/{reviewer_id}", response_model=PaperOut)
def remove_reviewer(
    paper_id: UUID,
    reviewer_id: UUID,
    current_user: User = Depends(get_current_user),
) -> PaperOut:
    return service.remove_reviewer(str(paper_id), str(reviewer_id), current_user)


@router.post("/papers/{paper_id}/set-deadline", response_model=PaperOut)
def set_deadline(
    paper_id: UUID,
    body: SetDeadlineRequest,
    current_user: User = Depends(get_current_user),
) -> PaperOut:
    return service.set_deadline(
        str(paper_id),
        current_user,
        deadline=body.deadline,
        reviewer_id=(str(body.reviewer_id) if body.reviewer_id else None),
    )


@router.post("/papers/{paper_id}/ratings", response_model=PaperOut)
def submit_ratings(
    paper_id: UUID,
    body: SubmitRatingsRequest,
    current_user: User = Depends(get_current_user),
) -> PaperOut:
    return service.submit_ratings(str(paper_id), current_user, ratings=body.ratings)


@router.post("/papers/{paper_id}/checklist", response_model=PaperOut)
def update_checklist(
    paper_id: UUID,
    body: ChecklistRequest,
    current_user: User = Depends(get_current_user),
) -> PaperOut:
    return service.update_checklist(
        str(paper_id),
        current_user,
        checklist_state=body.checklist_state,
        complete=body.complete,
    )


@router.post("/papers/{paper_id}/notify-reviewers", status_code=204)
def notify_reviewers(
    paper_id: UUID,
    body: NotifyReviewersRequest,
    current_user: User = Depends(get_current_user),
) -> None:
    service.notify_reviewers(
        str(paper_id),
        current_user,
        user_ids=[str(u) for u in body.user_ids],
        message=body.message,
    )


@router.post("/papers/{paper_id}/ai-review/retry", response_model=PaperOut)
def retry_ai_review(
    paper_id: UUID, current_user: User = Depends(get_current_user)
) -> PaperOut:
    return service.retry_ai_review(str(paper_id), current_user)


@router.post("/papers/{paper_id}/format-check/retry", response_model=PaperOut)
def retry_format_reference_check(
    paper_id: UUID, current_user: User = Depends(get_current_user)
) -> PaperOut:
    return service.retry_format_reference_check(str(paper_id), current_user)


@router.post("/papers/{paper_id}/start-review", response_model=PaperOut)
def start_review(
    paper_id: UUID,
    current_user: User = Depends(get_current_user),
) -> PaperOut:
    return service.start_review(str(paper_id), current_user)


@router.post("/papers/{paper_id}/restart", response_model=PaperOut)
def restart_round(
    paper_id: UUID,
    current_user: User = Depends(get_current_user),
) -> PaperOut:
    return service.restart_round(str(paper_id), current_user)


@router.get("/papers/{paper_id}/activity", response_model=list[ActivityOut])
def list_activity(
    paper_id: UUID, current_user: User = Depends(get_current_user)
) -> list[ActivityOut]:
    return service.list_activity(str(paper_id), current_user)


@router.post(
    "/papers/{paper_id}/requests/{request_id}/resolve", response_model=PaperOut
)
def resolve_request(
    paper_id: UUID,
    request_id: UUID,
    body: ResolveRequestRequest,
    current_user: User = Depends(get_current_user),
) -> PaperOut:
    return service.resolve_request(
        str(paper_id),
        str(request_id),
        current_user,
        decision=body.decision,
        new_deadline=body.new_deadline,
    )


# ---------------------------------------------------------------------------
# Reviews (per-reviewer-row actions)
# ---------------------------------------------------------------------------


@router.post("/reviews/{reviewer_id}/complete", response_model=PaperOut)
def complete_review(
    reviewer_id: UUID, current_user: User = Depends(get_current_user)
) -> PaperOut:
    return service.complete_review(str(reviewer_id), current_user)


@router.post("/reviews/{reviewer_id}/decline", response_model=PaperOut)
def decline_review(
    reviewer_id: UUID,
    body: DeclineRequest,
    current_user: User = Depends(get_current_user),
) -> PaperOut:
    return service.submit_decline(str(reviewer_id), current_user, reason=body.reason)


@router.post("/reviews/{reviewer_id}/reschedule", response_model=PaperOut)
def reschedule_review(
    reviewer_id: UUID,
    body: RescheduleRequest,
    current_user: User = Depends(get_current_user),
) -> PaperOut:
    return service.submit_reschedule(
        str(reviewer_id),
        current_user,
        reason=body.reason,
        requested_date=body.requested_date,
    )


# ---------------------------------------------------------------------------
# Lab activity feed
# ---------------------------------------------------------------------------


@router.get("/labs/{lab_id}/paper-activity", response_model=list[ActivityOut])
def lab_activity(
    lab_id: UUID, current_user: User = Depends(get_current_user)
) -> list[ActivityOut]:
    return service.list_lab_activity(str(lab_id), current_user)


# ---------------------------------------------------------------------------
# Lab review analytics
# ---------------------------------------------------------------------------


@router.get(
    "/labs/{lab_id}/review-heatmap", response_model=list[ReviewHeatmapItem]
)
def lab_review_heatmap(
    lab_id: UUID, current_user: User = Depends(get_current_user)
) -> list[ReviewHeatmapItem]:
    return service.get_review_heatmap(str(lab_id), current_user)


@router.get(
    "/labs/{lab_id}/review-leaderboard",
    response_model=list[ReviewerLeaderboardItem],
)
def lab_review_leaderboard(
    lab_id: UUID, current_user: User = Depends(get_current_user)
) -> list[ReviewerLeaderboardItem]:
    return service.get_reviewer_leaderboard(str(lab_id), current_user)


@router.get(
    "/labs/{lab_id}/reviewers/{user_id}/review-detail",
    response_model=ReviewerDetailOut,
)
def lab_reviewer_detail(
    lab_id: UUID,
    user_id: UUID,
    current_user: User = Depends(get_current_user),
) -> ReviewerDetailOut:
    return service.get_reviewer_review_detail(str(lab_id), str(user_id), current_user)


@router.get(
    "/labs/{lab_id}/reviewers/{user_id}/score-timeseries",
    response_model=list[ReviewerScoreTimeseriesItem],
)
def lab_reviewer_score_timeseries(
    lab_id: UUID,
    user_id: UUID,
    current_user: User = Depends(get_current_user),
) -> list[ReviewerScoreTimeseriesItem]:
    return service.get_reviewer_score_timeseries(str(lab_id), str(user_id), current_user)
