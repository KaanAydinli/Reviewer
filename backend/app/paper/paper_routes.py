from fastapi import APIRouter, Query
from app.paper.paper_models import PaperOut, ReviewerInfo, ReviewerStats, AssignReviewerRequest, CreatePaperRequest, UpdatePaperStatusRequest, ReviewerRequestCreate, ResolveReviewerRequest, UserNotification
import app.paper.paper_service as service

router = APIRouter(prefix="/papers", tags=["papers"])
reviewer_router = APIRouter(prefix="/reviewers", tags=["reviewers"])


# ---------- Paper endpoints ----------

@router.get("", response_model=list[PaperOut])
def list_papers(
    exclude_drafts: bool = Query(False, description="If true, draft papers are hidden (for host view)")
):
    """Return papers. Set exclude_drafts=true for host view to hide draft papers."""
    return service.get_all_papers(exclude_drafts=exclude_drafts)


@router.post("", response_model=PaperOut, status_code=201)
def create_paper(body: CreatePaperRequest):
    """Create a new draft paper."""
    return service.create_paper(body)


@router.get("/{paper_id}", response_model=PaperOut)
def get_paper(paper_id: str):
    """Return a single paper with full reviewer info and count."""
    return service.get_paper(paper_id)


@router.patch("/{paper_id}/status", response_model=PaperOut)
def update_paper_status(paper_id: str, body: UpdatePaperStatusRequest):
    """Update a paper's status. Draft papers have their reviewers cleared."""
    return service.update_paper_status(paper_id, body)


@router.get("/{paper_id}/reviewers", response_model=list[ReviewerInfo])
def get_paper_reviewers(paper_id: str):
    """Return only the reviewers for a given paper."""
    return service.get_paper_reviewers(paper_id)


@router.post("/{paper_id}/reviewers", response_model=PaperOut)
def assign_reviewer(paper_id: str, body: AssignReviewerRequest):
    """Assign a reviewer to a paper."""
    return service.assign_reviewer(paper_id, body.reviewer_id)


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
