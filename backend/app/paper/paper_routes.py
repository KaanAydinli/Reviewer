from fastapi import APIRouter, Query, Depends, HTTPException
from typing import Optional
from pydantic import BaseModel
from app.paper.paper_models import PaperOut, ReviewerInfo, ReviewerStats, AssignReviewerRequest, CreatePaperRequest, UpdatePaperStatusRequest, ReviewerRequestCreate, ResolveReviewerRequest, ResolveAuthorSubmissionRequest, ReviewerCompletionRequest, UserNotification, CalendarEvent, CreateCalendarEventRequest
from app.paper import paper_core_service, paper_status_service, paper_calendar_service, paper_reviewer_service
from app.auth.dependencies import get_current_user
from app.auth.auth_model import User

router = APIRouter(prefix="/papers", tags=["papers"])
reviewer_router = APIRouter(prefix="/reviewers", tags=["reviewers"])
calendar_router = APIRouter(prefix="/calendar", tags=["calendar"])

class UpdateEventDateRequest(BaseModel):
    date: str














# ---------- Paper endpoints ----------

@router.get("", response_model=list[PaperOut])
def list_papers(
    exclude_drafts: bool = Query(False, description="If true, draft papers are hidden (for host view)")
):
    """Return papers. Set exclude_drafts=true for host view to hide draft papers."""
    return paper_core_service.get_all_papers(exclude_drafts=exclude_drafts)



@router.post("", response_model=PaperOut, status_code=201)
def create_paper(
    body: CreatePaperRequest,
    current_user: User = Depends(get_current_user),
):
    """Create a new paper in waiting_review stage."""
    return paper_core_service.create_paper(body, current_user.id)


@router.get("/{paper_id}", response_model=PaperOut)
def get_paper(paper_id: str):
    """Return a single paper with full reviewer info and count."""
    return paper_core_service.get_paper(paper_id)


@router.patch("/{paper_id}/status", response_model=PaperOut)
def update_paper_status(
    paper_id: str,
    body: UpdatePaperStatusRequest,
    current_user: User = Depends(get_current_user),
):
    """Update a paper's status among waiting_review, in_review, review_done."""
    return paper_status_service.update_paper_status(paper_id, body, current_user.id, current_user.email)



@router.get("/{paper_id}/reviewers", response_model=list[ReviewerInfo])
def get_paper_reviewers(paper_id: str):
    """Return only the reviewers for a given paper."""
    return paper_core_paper_reviewer_service.get_paper_reviewers(paper_id)


@router.post("/{paper_id}/reviewers", response_model=PaperOut)
def assign_reviewer(paper_id: str, body: AssignReviewerRequest):
    """Assign a reviewer to a paper."""
    return paper_reviewer_service.assign_reviewer(paper_id, body.reviewer_id, body.deadline_date)


@router.delete("/{paper_id}/reviewers/{reviewer_id}", response_model=PaperOut)
def unassign_reviewer(paper_id: str, reviewer_id: str):
    """Remove a reviewer from a paper."""
    return paper_reviewer_service.unassign_reviewer(paper_id, reviewer_id)


@router.post("/{paper_id}/reviewers/{reviewer_id}/requests", response_model=PaperOut)
def create_reviewer_request(paper_id: str, reviewer_id: str, body: ReviewerRequestCreate):
    """Submit a decline or reschedule request for a reviewer."""
    return paper_reviewer_service.create_reviewer_request(paper_id, reviewer_id, body)


@router.post("/{paper_id}/reviewers/{reviewer_id}/requests/resolve", response_model=PaperOut)
def resolve_reviewer_request(paper_id: str, reviewer_id: str, body: ResolveReviewerRequest):
    """Resolve a reviewer's request."""
    return paper_reviewer_service.resolve_reviewer_request(paper_id, reviewer_id, body.accept)


@router.post("/{paper_id}/reviewers/{reviewer_id}/complete", response_model=PaperOut)
def mark_reviewer_completion(paper_id: str, reviewer_id: str, body: ReviewerCompletionRequest):
    """Mark a reviewer as completed (or not completed) and auto-transition when all reviewers finish."""
    return paper_reviewer_service.mark_reviewer_completion(paper_id, reviewer_id, body)


@router.post("/{paper_id}/submission-request", response_model=PaperOut)
def create_author_submission_request(
    paper_id: str,
    current_user: User = Depends(get_current_user),
):
    """Author requests host approval to move from review_done to paper_submitted."""
    return paper_status_service.create_author_submission_request(
        paper_id,
        current_user.id,
        current_user.email,
    )


@router.post("/{paper_id}/submission-request/resolve", response_model=PaperOut)
def resolve_author_submission_request(
    paper_id: str,
    body: ResolveAuthorSubmissionRequest,
    current_user: User = Depends(get_current_user),
):
    """Host approves or rejects author's submission request."""
    return paper_status_service.resolve_author_submission_request(
        paper_id,
        body.accept,
        current_user.id,
        current_user.email,
    )


from app.paper.paper_models import SubmissionDecisionRequest

@router.post("/{paper_id}/submission-decision", response_model=PaperOut)
def record_submission_decision(
    paper_id: str,
    body: SubmissionDecisionRequest,
    current_user: User = Depends(get_current_user),
):
    """Host or Author records the venue's decision (accepted, declined, change_required)."""
    return paper_status_service.record_submission_decision(
        paper_id,
        body.decision,
        current_user.id,
        current_user.email,
    )


# ---------- Reviewer endpoints ----------

@reviewer_router.get("/{reviewer_id}/stats", response_model=ReviewerStats)
def get_reviewer_stats(reviewer_id: str):
    """Return reviewer stats: active paper count, list of all assigned papers."""
    return paper_reviewer_service.get_reviewer_stats(reviewer_id)


@reviewer_router.get("/{reviewer_id}/notifications", response_model=list[UserNotification])
def get_reviewer_notifications(reviewer_id: str):
    """Get unread notifications for a reviewer."""
    return paper_reviewer_service.get_reviewer_notifications(reviewer_id)


@reviewer_router.delete("/{reviewer_id}/notifications/{notification_id}")
def dismiss_notification(reviewer_id: str, notification_id: str):
    """Mark a notification as read/dismissed."""
    return paper_reviewer_service.dismiss_notification(reviewer_id, notification_id)


# ---------- Calendar endpoints ----------

@calendar_router.get("", response_model=list[CalendarEvent])
def get_calendar_events(
    reviewer_id: Optional[str] = Query(None, description="If set, filters events by reviewer id"),
    user_name: Optional[str] = Query(None, description="If set with reviewer_id, includes papers authored by this user"),
):
    """Get calendar events. Pass reviewer_id (and optionally user_name) for attendee view; omit for host view."""
    return paper_calendar_service.get_calendar_events(reviewer_id, user_name)


@calendar_router.post("", response_model=CalendarEvent, status_code=201)
def create_calendar_event(body: CreateCalendarEventRequest):
    """Create a custom calendar event."""
    return paper_calendar_service.create_calendar_event(body)


@calendar_router.patch("/{event_id}", response_model=CalendarEvent)
def update_calendar_event_date(event_id: str, body: UpdateEventDateRequest):
    """Update a calendar event's date."""
    return paper_calendar_service.update_calendar_event_date(event_id, body.date)


@calendar_router.delete("/{event_id}")
def delete_calendar_event(event_id: str):
    """Delete a calendar event by id."""
    return paper_calendar_service.delete_calendar_event(event_id)
