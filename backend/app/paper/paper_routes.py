from fastapi import APIRouter, Query, Depends
from typing import Optional
from pydantic import BaseModel
from app.paper.paper_models import PaperOut, ReviewerInfo, ReviewerStats, AssignReviewerRequest, CreatePaperRequest, UpdatePaperStatusRequest, ReviewerRequestCreate, ResolveReviewerRequest, ResolveAuthorSubmissionRequest, ReviewerCompletionRequest, UserNotification, CalendarEvent, CreateCalendarEventRequest, PaperPipelineState, UpdatePaperPipelineRequest, MarkPipelineStepRequest, CreateVenueBranchRequest, UpdatePipelineBranchRequest, ClosePipelineBranchRequest, SwitchPipelineBranchRequest, NormalizePipelinesResponse
import app.paper.paper_service as service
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
    return service.get_all_papers(exclude_drafts=exclude_drafts)


@router.post("/normalize-pipelines", response_model=NormalizePipelinesResponse)
def normalize_pipelines(current_user: User = Depends(get_current_user)):
    """Normalize all paper pipelines to branch-aware shape to avoid legacy response inconsistencies."""
    _ = current_user
    return service.normalize_all_paper_pipelines()


@router.post("", response_model=PaperOut, status_code=201)
def create_paper(
    body: CreatePaperRequest,
    current_user: User = Depends(get_current_user),
):
    """Create a new draft paper."""
    return service.create_paper(body, current_user.id)


@router.get("/{paper_id}", response_model=PaperOut)
def get_paper(paper_id: str):
    """Return a single paper with full reviewer info and count."""
    return service.get_paper(paper_id)


@router.patch("/{paper_id}/status", response_model=PaperOut)
def update_paper_status(
    paper_id: str,
    body: UpdatePaperStatusRequest,
    current_user: User = Depends(get_current_user),
):
    """Update a paper's status. Draft papers have their reviewers cleared."""
    return service.update_paper_status(paper_id, body, current_user.id, current_user.email)


@router.get("/{paper_id}/pipeline", response_model=PaperPipelineState)
def get_paper_pipeline(paper_id: str):
    """Return the paper pipeline definition and current step state."""
    return service.get_paper_pipeline(paper_id)


@router.patch("/{paper_id}/pipeline", response_model=PaperPipelineState)
def update_paper_pipeline(
    paper_id: str,
    body: UpdatePaperPipelineRequest,
    current_user: User = Depends(get_current_user),
):
    """Reorder pipeline steps. Base steps keep their relative order."""
    return service.update_paper_pipeline(paper_id, body, current_user.id, current_user.email)


@router.post("/{paper_id}/pipeline/mark", response_model=PaperOut)
def mark_pipeline_step(
    paper_id: str,
    body: MarkPipelineStepRequest,
    current_user: User = Depends(get_current_user),
):
    """Mark a pipeline step as complete or skipped with optional confirmation flags."""
    return service.mark_pipeline_step(paper_id, body, current_user.id, current_user.email)


@router.post("/{paper_id}/pipeline/branches", response_model=PaperOut)
def create_venue_branch(
    paper_id: str,
    body: CreateVenueBranchRequest,
    current_user: User = Depends(get_current_user),
):
    """Create a new venue branch from current active branch."""
    return service.create_venue_branch(paper_id, body, current_user.id, current_user.email)


@router.post("/{paper_id}/pipeline/branches/switch", response_model=PaperOut)
def switch_pipeline_branch(
    paper_id: str,
    body: SwitchPipelineBranchRequest,
    current_user: User = Depends(get_current_user),
):
    """Switch active pipeline branch."""
    return service.switch_pipeline_branch(paper_id, body, current_user.id, current_user.email)


@router.patch("/{paper_id}/pipeline/branches/{branch_id}", response_model=PaperOut)
def rename_pipeline_branch(
    paper_id: str,
    branch_id: str,
    body: UpdatePipelineBranchRequest,
    current_user: User = Depends(get_current_user),
):
    """Rename an existing pipeline branch."""
    return service.update_pipeline_branch(paper_id, branch_id, body, current_user.id, current_user.email)


@router.post("/{paper_id}/pipeline/branches/{branch_id}/close", response_model=PaperOut)
def close_pipeline_branch(
    paper_id: str,
    branch_id: str,
    body: ClosePipelineBranchRequest,
    current_user: User = Depends(get_current_user),
):
    """Close a pipeline branch after explicit confirmation."""
    return service.close_pipeline_branch(paper_id, branch_id, body, current_user.id, current_user.email)


@router.get("/{paper_id}/reviewers", response_model=list[ReviewerInfo])
def get_paper_reviewers(paper_id: str):
    """Return only the reviewers for a given paper."""
    return service.get_paper_reviewers(paper_id)


@router.post("/{paper_id}/reviewers", response_model=PaperOut)
def assign_reviewer(paper_id: str, body: AssignReviewerRequest):
    """Assign a reviewer to a paper."""
    return service.assign_reviewer(paper_id, body.reviewer_id, body.deadline_date)


@router.delete("/{paper_id}/reviewers/{reviewer_id}", response_model=PaperOut)
def unassign_reviewer(paper_id: str, reviewer_id: str):
    """Remove a reviewer from a paper."""
    return service.unassign_reviewer(paper_id, reviewer_id)


@router.post("/{paper_id}/reviewers/{reviewer_id}/requests", response_model=PaperOut)
def create_reviewer_request(paper_id: str, reviewer_id: str, body: ReviewerRequestCreate):
    """Submit a decline or reschedule request for a reviewer."""
    return service.create_reviewer_request(paper_id, reviewer_id, body)


@router.post("/{paper_id}/reviewers/{reviewer_id}/requests/resolve", response_model=PaperOut)
def resolve_reviewer_request(paper_id: str, reviewer_id: str, body: ResolveReviewerRequest):
    """Resolve a reviewer's request."""
    return service.resolve_reviewer_request(paper_id, reviewer_id, body.accept)


@router.post("/{paper_id}/reviewers/{reviewer_id}/complete", response_model=PaperOut)
def mark_reviewer_completion(paper_id: str, reviewer_id: str, body: ReviewerCompletionRequest):
    """Mark a reviewer as completed (or not completed) and auto-transition when all reviewers finish."""
    return service.mark_reviewer_completion(paper_id, reviewer_id, body)


@router.post("/{paper_id}/submission-request", response_model=PaperOut)
def create_author_submission_request(
    paper_id: str,
    current_user: User = Depends(get_current_user),
):
    """Author requests host approval to move from review_done to paper_submitted."""
    return service.create_author_submission_request(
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
    return service.resolve_author_submission_request(
        paper_id,
        body.accept,
        current_user.id,
        current_user.email,
    )


# ---------- Reviewer endpoints ----------

@reviewer_router.get("/{reviewer_id}/stats", response_model=ReviewerStats)
def get_reviewer_stats(reviewer_id: str):
    """Return reviewer stats: active paper count, list of all assigned papers."""
    return service.get_reviewer_stats(reviewer_id)


@reviewer_router.get("/{reviewer_id}/notifications", response_model=list[UserNotification])
def get_reviewer_notifications(reviewer_id: str):
    """Get unread notifications for a reviewer."""
    return service.get_reviewer_notifications(reviewer_id)


@reviewer_router.delete("/{reviewer_id}/notifications/{notification_id}")
def dismiss_notification(reviewer_id: str, notification_id: str):
    """Mark a notification as read/dismissed."""
    return service.dismiss_notification(reviewer_id, notification_id)


# ---------- Calendar endpoints ----------

@calendar_router.get("", response_model=list[CalendarEvent])
def get_calendar_events(
    reviewer_id: Optional[str] = Query(None, description="If set, filters events by reviewer id"),
    user_name: Optional[str] = Query(None, description="If set with reviewer_id, includes papers authored by this user"),
):
    """Get calendar events. Pass reviewer_id (and optionally user_name) for attendee view; omit for host view."""
    return service.get_calendar_events(reviewer_id, user_name)


@calendar_router.post("", response_model=CalendarEvent, status_code=201)
def create_calendar_event(body: CreateCalendarEventRequest):
    """Create a custom calendar event."""
    return service.create_calendar_event(body)


@calendar_router.patch("/{event_id}", response_model=CalendarEvent)
def update_calendar_event_date(event_id: str, body: UpdateEventDateRequest):
    """Update a calendar event's date."""
    return service.update_calendar_event_date(event_id, body.date)


@calendar_router.delete("/{event_id}")
def delete_calendar_event(event_id: str):
    """Delete a calendar event by id."""
    return service.delete_calendar_event(event_id)
