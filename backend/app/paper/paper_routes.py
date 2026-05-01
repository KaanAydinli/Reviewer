import base64
import json

from fastapi import APIRouter, Query, Depends, HTTPException, Request
from typing import Optional
from pydantic import BaseModel
from app.paper.paper_models import PaperOut, ReviewerInfo, ReviewerStats, AssignReviewerRequest, CreatePaperRequest, UpdatePaperStatusRequest, ReviewerRequestCreate, ResolveReviewerRequest, ResolveAuthorSubmissionRequest, ReviewerCompletionRequest, UserNotification, CalendarEvent, CreateCalendarEventRequest, SetResponseDeadlineRequest, RoundOutcomeRequest, AssignmentResponseRequest, SetVenueRequest
from app.paper import paper_core_service, paper_status_service, paper_calendar_service, paper_reviewer_service
from app.paper.paper_calendar_service import upsert_response_deadline
from app.auth.dependencies import get_current_user
from app.auth.auth_model import User
from app.config import get_settings
from app.lab.lab_service import get_my_labs

router = APIRouter(prefix="/papers", tags=["papers"])
reviewer_router = APIRouter(prefix="/reviewers", tags=["reviewers"])
calendar_router = APIRouter(prefix="/calendar", tags=["calendar"])
_settings = get_settings()

class UpdateEventDateRequest(BaseModel):
    date: str


class ScoreReviewerRequest(BaseModel):
    points: int
    reason: str | None = None


def _selected_lab_id_or_raise(request: Request, user_id: str) -> str:
    def _derive_or_raise() -> str:
        derived = get_my_labs(user_id=user_id, selected_lab_id=None).selected_lab_id
        if not derived:
            raise HTTPException(status_code=400, detail="No lab found for this account. Create or join a lab first.")
        return derived

    raw = request.cookies.get(_settings.LAB_SESSION_COOKIE)
    if not raw:
        return _derive_or_raise()

    try:
        decoded = base64.urlsafe_b64decode(raw.encode()).decode()
        payload = json.loads(decoded)
    except Exception:
        # Mirror labs endpoints behavior: tolerate bad cookies and derive active lab.
        return _derive_or_raise()

    selected_lab_id = payload.get("selected_lab_id") if isinstance(payload, dict) else None
    if not isinstance(selected_lab_id, str) or not selected_lab_id:
        return _derive_or_raise()

    # Trust the lab session cookie value; labs endpoints already enforce membership rules.
    return selected_lab_id


def _assert_paper_in_selected_lab(request: Request, paper_id: str, user_id: str) -> str:
    selected_lab_id = _selected_lab_id_or_raise(request, user_id)
    paper_core_service.get_paper_for_lab(paper_id, lab_id=selected_lab_id)
    return selected_lab_id














# ---------- Paper endpoints ----------

@router.get("", response_model=list[PaperOut])
def list_papers(
    request: Request,
    lab_id: Optional[str] = Query(None, description="Optional explicit lab id to scope papers list"),
    current_user: User = Depends(get_current_user),
):
    if lab_id:
        return paper_core_service.get_all_papers(lab_id=lab_id)

    try:
        selected_lab_id = _selected_lab_id_or_raise(request, current_user.id)
    except Exception:
        return []
    return paper_core_service.get_all_papers(lab_id=selected_lab_id)



@router.post("", response_model=PaperOut, status_code=201)
def create_paper(
    request: Request,
    body: CreatePaperRequest,
    current_user: User = Depends(get_current_user),
):
    """Create a new paper in waiting_review stage."""
    try:
        selected_lab_id = _selected_lab_id_or_raise(request, current_user.id)
    except HTTPException:
        if body.lab_id is None:
            raise
        selected_lab_id = str(body.lab_id)
    return paper_core_service.create_paper(body, current_user.id, lab_id=selected_lab_id)


@router.get("/{paper_id}", response_model=PaperOut)
def get_paper(
    paper_id: str,
    request: Request,
    current_user: User = Depends(get_current_user),
):
    """Return a single paper with full reviewer info and count."""
    selected_lab_id = _selected_lab_id_or_raise(request, current_user.id)
    return paper_core_service.get_paper_for_lab(paper_id, lab_id=selected_lab_id)


@router.patch("/{paper_id}/venue", response_model=PaperOut)
def set_paper_venue(
    paper_id: str,
    request: Request,
    body: SetVenueRequest,
    current_user: User = Depends(get_current_user),
):
    _assert_paper_in_selected_lab(request, paper_id, current_user.id)
    return paper_core_service.set_paper_venue(paper_id, body.venue_id, current_user.id, current_user.email)


@router.patch("/{paper_id}/status", response_model=PaperOut)
def update_paper_status(
    paper_id: str,
    request: Request,
    body: UpdatePaperStatusRequest,
    current_user: User = Depends(get_current_user),
):
    """Update a paper's status among waiting_review, in_review, review_done."""
    _assert_paper_in_selected_lab(request, paper_id, current_user.id)
    return paper_status_service.update_paper_status(paper_id, body, current_user.id, current_user.email)



@router.get("/{paper_id}/reviewers", response_model=list[ReviewerInfo])
def get_paper_reviewers(
    paper_id: str,
    request: Request,
    current_user: User = Depends(get_current_user),
):
    """Return only the reviewers for a given paper."""
    _assert_paper_in_selected_lab(request, paper_id, current_user.id)
    return paper_reviewer_service.get_paper_reviewers(paper_id)


@router.post("/{paper_id}/reviewers", response_model=PaperOut)
def assign_reviewer(
    paper_id: str,
    body: AssignReviewerRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
):
    """Assign a reviewer to a paper."""
    _assert_paper_in_selected_lab(request, paper_id, current_user.id)
    return paper_reviewer_service.assign_reviewer(
        paper_id,
        body.reviewer_id,
        body.deadline_date,
        body.response_deadline,
        current_user.id,
        current_user.email,
    )


@router.delete("/{paper_id}/reviewers/{reviewer_id}", response_model=PaperOut)
def unassign_reviewer(
    paper_id: str,
    reviewer_id: str,
    request: Request,
    current_user: User = Depends(get_current_user),
):
    """Remove a reviewer from a paper."""
    _assert_paper_in_selected_lab(request, paper_id, current_user.id)
    return paper_reviewer_service.unassign_reviewer(
        paper_id,
        reviewer_id,
        current_user.id,
        current_user.email,
    )


@router.post("/{paper_id}/reviewers/{reviewer_id}/respond", response_model=PaperOut)
def reviewer_respond_to_assignment(
    paper_id: str,
    reviewer_id: str,
    body: AssignmentResponseRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
):
    """Reviewer accepts or declines their assignment request."""
    _assert_paper_in_selected_lab(request, paper_id, current_user.id)
    return paper_reviewer_service.respond_to_assignment(paper_id, reviewer_id, body.accept, body.reason)


@router.post("/{paper_id}/reviewers/{reviewer_id}/requests", response_model=PaperOut)
def create_reviewer_request(
    paper_id: str,
    reviewer_id: str,
    body: ReviewerRequestCreate,
    request: Request,
    current_user: User = Depends(get_current_user),
):
    """Submit a decline or reschedule request for a reviewer."""
    _assert_paper_in_selected_lab(request, paper_id, current_user.id)
    return paper_reviewer_service.create_reviewer_request(paper_id, reviewer_id, body)


@router.post("/{paper_id}/reviewers/{reviewer_id}/requests/resolve", response_model=PaperOut)
def resolve_reviewer_request(
    paper_id: str,
    reviewer_id: str,
    body: ResolveReviewerRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
):
    """Resolve a reviewer's request."""
    _assert_paper_in_selected_lab(request, paper_id, current_user.id)
    return paper_reviewer_service.resolve_reviewer_request(
        paper_id,
        reviewer_id,
        body.accept,
        current_user.id,
        current_user.email,
    )


@router.post("/{paper_id}/reviewers/{reviewer_id}/complete", response_model=PaperOut)
def mark_reviewer_completion(
    paper_id: str,
    reviewer_id: str,
    body: ReviewerCompletionRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
):
    """Mark a reviewer as completed (or not completed) and auto-transition when all reviewers finish."""
    _assert_paper_in_selected_lab(request, paper_id, current_user.id)
    return paper_reviewer_service.mark_reviewer_completion(paper_id, reviewer_id, body)


@router.post("/{paper_id}/reviewers/{reviewer_id}/score", response_model=PaperOut)
def score_reviewer(
    paper_id: str,
    reviewer_id: str,
    body: ScoreReviewerRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
) -> PaperOut:
    """Author scores a reviewer after reviews are completed for the paper."""
    # Ensure the paper belongs to the active lab
    _assert_paper_in_selected_lab(request, paper_id, current_user.id)
    return paper_reviewer_service.score_reviewer(paper_id, reviewer_id, current_user.id, body.points, body.reason)

@router.post("/{paper_id}/submission-request", response_model=PaperOut)
def create_author_submission_request(
    paper_id: str,
    request: Request,
    current_user: User = Depends(get_current_user),
):
    """Author requests host approval to move from review_done to paper_submitted."""
    _assert_paper_in_selected_lab(request, paper_id, current_user.id)
    return paper_status_service.create_author_submission_request(
        paper_id,
        current_user.id,
        current_user.email,
    )


@router.post("/{paper_id}/submission-request/resolve", response_model=PaperOut)
def resolve_author_submission_request(
    paper_id: str,
    request: Request,
    body: ResolveAuthorSubmissionRequest,
    current_user: User = Depends(get_current_user),
):
    """Host approves or rejects author's submission request."""
    _assert_paper_in_selected_lab(request, paper_id, current_user.id)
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
    request: Request,
    body: SubmissionDecisionRequest,
    current_user: User = Depends(get_current_user),
):
    """Legacy: Host or Author records the venue's decision."""
    _assert_paper_in_selected_lab(request, paper_id, current_user.id)
    return paper_status_service.record_submission_decision(
        paper_id,
        body.decision,
        current_user.id,
        current_user.email,
    )


@router.post("/{paper_id}/outcome", response_model=PaperOut)
def record_round_outcome(
    paper_id: str,
    request: Request,
    body: RoundOutcomeRequest,
    current_user: User = Depends(get_current_user),
):
    """Record venue outcome after Review Done: accepted / rejected / change_required."""
    _assert_paper_in_selected_lab(request, paper_id, current_user.id)
    return paper_status_service.record_round_outcome(
        paper_id,
        body.decision,
        body.venue,
        current_user.id,
        current_user.email,
    )


@router.post("/{paper_id}/new-round", response_model=PaperOut)
def start_new_round(
    paper_id: str,
    request: Request,
    current_user: User = Depends(get_current_user),
):
    """Start a new review round after rejected / change_required outcome."""
    _assert_paper_in_selected_lab(request, paper_id, current_user.id)
    return paper_status_service.start_new_round(
        paper_id,
        current_user.id,
        current_user.email,
    )


@router.post("/{paper_id}/ai-review", response_model=PaperOut)
async def trigger_ai_review(
    paper_id: str,
    request: Request,
    current_user: User = Depends(get_current_user),
):
    """Trigger AI review via Playwright service, then mark ai_review_done."""
    _assert_paper_in_selected_lab(request, paper_id, current_user.id)
    return await paper_core_service.trigger_ai_review(paper_id, current_user.id, current_user.email)


@router.post("/{paper_id}/format-check", response_model=PaperOut)
def trigger_format_check(
    paper_id: str,
    request: Request,
    current_user: User = Depends(get_current_user),
):
    """Mark format check as done (host only)."""
    _assert_paper_in_selected_lab(request, paper_id, current_user.id)
    return paper_core_service.set_check_flag(paper_id, "format_check_done", current_user.id, current_user.email)


@router.post("/{paper_id}/reference-check", response_model=PaperOut)
def trigger_reference_check(
    paper_id: str,
    request: Request,
    current_user: User = Depends(get_current_user),
):
    """Mark reference check as done (host only)."""
    _assert_paper_in_selected_lab(request, paper_id, current_user.id)
    return paper_core_service.set_check_flag(paper_id, "reference_check_done", current_user.id, current_user.email)


@router.patch("/{paper_id}/response-deadline", response_model=PaperOut)
def set_response_deadline(
    paper_id: str,
    request: Request,
    body: SetResponseDeadlineRequest,
    current_user: User = Depends(get_current_user),
):
    """Set shared response deadline for all reviewers on this paper."""
    selected_lab_id = _assert_paper_in_selected_lab(request, paper_id, current_user.id)
    from app.paper.paper_store import _papers, _persist_paper, _today_str
    from app.paper.paper_core_service import _build_paper_out
    paper = _papers[paper_id]
    
    # Validation: Response deadline must not be after paper deadline
    from app.paper.paper_calendar_service import _parse_date, _validate_deadline_not_after_paper
    # Explicitly check for paper deadline existence first
    _validate_deadline_not_after_paper(paper_id, body.response_deadline)
            
    paper["response_deadline"] = body.response_deadline
    paper["response_deadline_set_at"] = _today_str()
    upsert_response_deadline(paper_id, body.response_deadline)
    _persist_paper(paper_id)
    return _build_paper_out(paper)


# ---------- Reviewer endpoints ----------

@reviewer_router.get("/{reviewer_id}/stats", response_model=ReviewerStats)
def get_reviewer_stats(
    reviewer_id: str,
    request: Request,
    current_user: User = Depends(get_current_user),
):
    """Return reviewer stats: active paper count, list of all assigned papers."""
    selected_lab_id = _selected_lab_id_or_raise(request, current_user.id)
    return paper_reviewer_service.get_reviewer_stats(reviewer_id, lab_id=selected_lab_id)


@reviewer_router.get("/{reviewer_id}/notifications", response_model=list[UserNotification])
def get_reviewer_notifications(
    reviewer_id: str,
    current_user: User = Depends(get_current_user),
):
    """Get unread notifications for a reviewer."""
    if reviewer_id != current_user.id:
        raise HTTPException(status_code=403, detail="You can only view your own notifications.")
    return paper_reviewer_service.get_reviewer_notifications(reviewer_id)


@reviewer_router.delete("/{reviewer_id}/notifications/{notification_id}")
def dismiss_notification(
    reviewer_id: str,
    notification_id: str,
    current_user: User = Depends(get_current_user),
):
    """Mark a notification as read/dismissed."""
    if reviewer_id != current_user.id:
        raise HTTPException(status_code=403, detail="You can only dismiss your own notifications.")
    return paper_reviewer_service.dismiss_notification(reviewer_id, notification_id)


# ---------- Calendar endpoints ----------

@calendar_router.get("", response_model=list[CalendarEvent])
def get_calendar_events(
    request: Request,
    reviewer_id: Optional[str] = Query(None, description="If set, filters events by reviewer id"),
    user_name: Optional[str] = Query(None, description="If set with reviewer_id, includes papers authored by this user"),
    lab_id: Optional[str] = Query(None, description="Optional explicit lab id to scope calendar events"),
    current_user: User = Depends(get_current_user),
):
    """Get calendar events. Pass reviewer_id (and optionally user_name) for attendee view; omit for host view."""
    if lab_id:
        return paper_calendar_service.get_calendar_events(reviewer_id, user_name, lab_id=lab_id)

    try:
        selected_lab_id = _selected_lab_id_or_raise(request, current_user.id)
    except HTTPException:
        # Avoid hard-failing calendar UI when session cookie is temporarily missing/stale.
        return []

    return paper_calendar_service.get_calendar_events(reviewer_id, user_name, lab_id=selected_lab_id)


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
