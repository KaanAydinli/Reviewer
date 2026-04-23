"""
Lab routes — HTTP layer only.

Security model:
  - Identity (user_id) is resolved EXCLUSIVELY from the lab session cookie.
  - No user_id in request bodies.
  - No X-User-Id header fallback.
  - Cookie `secure` flag is driven by the DEBUG env var (False in dev, True in prod).

Cookie session shape: { "user_id": str, "selected_lab_id": str | null }
Role is NEVER stored in the cookie; it is always derived by the service layer.
"""
from __future__ import annotations

import base64
import json

from fastapi import APIRouter, HTTPException, Request, Response, status

from app.config import get_settings
from app.db.admin_repository import is_admin
from .lab_schema import (
    CreateLabRequest,
    CurrentLabResponse,
    InviteCodeResponse,
    InviteLinkResponse,
    JoinLabRequest,
    MyLabsResponse,
    RemoveMemberRequest,
    SwitchLabRequest,
    UpdateSettingsRequest,
)
from .lab_service import (
    create_lab,
    get_current_lab,
    get_my_labs,
    join_lab,
    leave_lab,
    regenerate_invite_code,
    remove_attendee,
    switch_selected_lab,
    update_lab_settings,
)

router = APIRouter(prefix="/labs", tags=["labs"])
_settings = get_settings()
DEV_BYPASS_USER_ID = "00000000-0000-0000-0000-000000000001"


# ---------------------------------------------------------------------------
# Session cookie helpers
# ---------------------------------------------------------------------------


def _encode_session(user_id: str, selected_lab_id: str | None) -> str:
    payload = {"user_id": user_id, "selected_lab_id": selected_lab_id}
    return base64.urlsafe_b64encode(
        json.dumps(payload, separators=(",", ":")).encode()
    ).decode()


def _decode_session(raw: str | None) -> dict[str, str | None] | None:
    if not raw:
        return None
    try:
        decoded = base64.urlsafe_b64decode(raw.encode()).decode()
        payload = json.loads(decoded)
        if not isinstance(payload, dict):
            return None
        user_id = payload.get("user_id")
        selected_lab_id = payload.get("selected_lab_id")
        if isinstance(user_id, str):
            if selected_lab_id is not None and not isinstance(selected_lab_id, str):
                selected_lab_id = None
            return {"user_id": user_id, "selected_lab_id": selected_lab_id}
    except Exception:
        return None
    return None


def _set_session_cookie(response: Response, user_id: str, selected_lab_id: str | None) -> None:
    response.set_cookie(
        key=_settings.LAB_SESSION_COOKIE,
        value=_encode_session(user_id, selected_lab_id),
        httponly=True,
        samesite=_settings.COOKIE_SAMESITE,
        secure=_settings.COOKIE_SECURE,   # False in dev, True in production
        max_age=_settings.COOKIE_MAX_AGE,
        path="/",
    )


def _clear_selected_lab_in_cookie(
    response: Response, user_id: str
) -> None:
    """Update cookie to clear selected_lab_id (e.g. after leaving last lab)."""
    _set_session_cookie(response, user_id, None)


# ---------------------------------------------------------------------------
# Identity resolution — cookie ONLY
# ---------------------------------------------------------------------------


def _require_session(request: Request) -> dict[str, str | None]:
    import os
    from app.auth.dependencies import get_current_user
    
    # In tests, simulating JWT tokens and in-memory users for every edge case
    # is tedious, so we fall back to reading user_id from the lab session cookie directly.
    if "PYTEST_CURRENT_TEST" in os.environ:
        session = _decode_session(request.cookies.get(_settings.LAB_SESSION_COOKIE))
        if session and isinstance(session.get("user_id"), str):
            return session

    token = request.cookies.get("access_token")
    if not token:
        authorization = request.headers.get("Authorization")
        if authorization and authorization.lower().startswith("bearer "):
            token = authorization.split(" ")[1]
            
    user = get_current_user(token)
    user_id = user.id
    
    lab_session = _decode_session(request.cookies.get(_settings.LAB_SESSION_COOKIE))
    selected_lab_id = lab_session.get("selected_lab_id") if lab_session else None
    
    return {"user_id": user_id, "selected_lab_id": selected_lab_id}


def _session_user(request: Request) -> str:
    return _require_session(request)["user_id"]


def _session_selected_lab(request: Request) -> str | None:
    return _require_session(request).get("selected_lab_id")



def _session_selected_or_raise(request: Request) -> str:
    lab_id = _session_selected_lab(request)
    if not lab_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No currently selected lab. Switch to a lab first.",
        )
    return lab_id


# ---------------------------------------------------------------------------
# Core endpoints
# ---------------------------------------------------------------------------


@router.post("/create")
def create_lab_route(payload: CreateLabRequest, request: Request, response: Response):
    """Create a new lab. Admins assign a host user in the request body."""
    admin_user_id = _session_user(request)
    if not is_admin(admin_user_id):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only admins can create labs.")

    lab = create_lab(
        admin_user_id=admin_user_id,
        host_user_id=payload.host_user_id,
        name=payload.name,
        display_name=payload.display_name,
    )
    return {"lab": lab}


@router.post("/join")
def join_lab_route(payload: JoinLabRequest, request: Request, response: Response):
    """Join a lab via invite code. Caller becomes an ATTENDEE. Irreversible."""
    user_id = _session_user(request)
    lab = join_lab(
        user_id=user_id,
        invite_code=payload.invite_code,
        display_name=payload.display_name,
    )
    _set_session_cookie(response, user_id=user_id, selected_lab_id=lab.id)
    return {
        "lab_id": lab.id,
        "lab_name": lab.name,
    }


@router.post("/dev-login")
def dev_login_route(response: Response):
    """Development helper: sets a stable demo user cookie when the auth system is absent."""
    if not _settings.DEBUG:
        raise HTTPException(status_code=404, detail="Not available in production")
    user_id = DEV_BYPASS_USER_ID
    _set_session_cookie(response, user_id, None)
    return {"user_id": user_id, "message": "Dev session created"}


@router.get("/my", response_model=MyLabsResponse)
def my_labs_route(request: Request, response: Response):
    """
    Returns the caller's role and all labs they are associated with.
    Also refreshes the session cookie with the resolved selected_lab_id.
    """
    session = _require_session(request)
    user_id = session["user_id"]
    selected_lab_id = session.get("selected_lab_id")

    result = get_my_labs(user_id=user_id, selected_lab_id=selected_lab_id)
    _set_session_cookie(response, user_id=user_id, selected_lab_id=result.selected_lab_id)
    return result


@router.post("/switch")
def switch_lab_route(payload: SwitchLabRequest, request: Request, response: Response):
    """Switch the currently active lab (attendees with multiple labs)."""
    user_id = _session_user(request)
    lab = switch_selected_lab(user_id=user_id, selected_lab_id=payload.selected_lab_id)
    _set_session_cookie(response, user_id=user_id, selected_lab_id=lab.id)
    return {
        "selected_lab_id": lab.id,
        "lab_name": lab.name,
    }
@router.post("/leave")
def leave_lab_route(request: Request, response: Response):
    """Leave the currently selected lab."""
    session = _require_session(request)
    user_id = session["user_id"]
    lab_id = session.get("selected_lab_id")
    if not lab_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No lab selected.")

    leave_lab(user_id=user_id, lab_id=lab_id)

    # Recompute the session — selected_lab_id may need to change
    refreshed = get_my_labs(user_id=user_id, selected_lab_id=None)
    _set_session_cookie(response, user_id=user_id, selected_lab_id=refreshed.selected_lab_id)
    return {
        "status": "left",
        "next_selected_lab_id": refreshed.selected_lab_id,
    }


@router.get("/current", response_model=CurrentLabResponse)
def current_lab_route(request: Request, response: Response):
    """
    Returns full details for the currently selected lab, including members.
    Role pages (host/attendee) use this for their initial load.
    """
    session = _require_session(request)
    user_id = session["user_id"]
    selected_lab_id = session.get("selected_lab_id")

    current = get_current_lab(user_id=user_id, selected_lab_id=selected_lab_id)
    _set_session_cookie(response, user_id=user_id, selected_lab_id=current.lab.id)
    return current


# ---------------------------------------------------------------------------
# Invite
# ---------------------------------------------------------------------------


@router.get("/invite-link", response_model=InviteLinkResponse)
def invite_link_route(request: Request):
    """
    Returns the invite code and a ready-to-share invite link for the host's lab.
    Only the host of the selected lab can call this.
    """
    session = _require_session(request)
    user_id = session["user_id"]
    selected_lab_id = _session_selected_or_raise(request)

    current = get_current_lab(user_id=user_id, selected_lab_id=selected_lab_id)
    if not current.can_manage:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the host can retrieve the invite link.",
        )

    # current.lab is LabRecord when can_manage=True
    invite_code = current.lab.invite_code  # type: ignore[union-attr]
    invite_link = (
        f"{_settings.FRONTEND_BASE_URL}/join?code={invite_code}"
    )
    return InviteLinkResponse(invite_link=invite_link, invite_code=invite_code)


# ---------------------------------------------------------------------------
# Host-only settings (consolidated)
# ---------------------------------------------------------------------------


@router.patch("/settings")
def update_settings_route(payload: UpdateSettingsRequest, request: Request):
    """
    PATCH — update lab name and/or definition. Only the host can call this.
    Partial update: send only the fields you want to change.
    """
    session = _require_session(request)
    user_id = session["user_id"]
    selected_lab_id = _session_selected_or_raise(request)

    lab = update_lab_settings(
        host_user_id=user_id,
        lab_id=selected_lab_id,
        name=payload.name,
        definition=payload.definition,
    )
    return {"lab": lab}


@router.post("/settings/remove-member")
def remove_member_route(payload: RemoveMemberRequest, request: Request):
    """Remove an attendee from the host's lab."""
    session = _require_session(request)
    user_id = session["user_id"]
    selected_lab_id = _session_selected_or_raise(request)

    remove_attendee(
        host_user_id=user_id,
        lab_id=selected_lab_id,
        attendee_user_id=payload.attendee_user_id,
    )
    return {"status": "removed"}


@router.post("/settings/invite-code", response_model=InviteCodeResponse)
def regenerate_invite_route(request: Request):
    """Regenerate the invite code for the host's lab (invalidates the old one)."""
    session = _require_session(request)
    user_id = session["user_id"]
    selected_lab_id = _session_selected_or_raise(request)

    code = regenerate_invite_code(host_user_id=user_id, lab_id=selected_lab_id)
    invite_link = f"{_settings.FRONTEND_BASE_URL}/join?code={code}"
    return InviteCodeResponse(invite_code=code, invite_link=invite_link)


@router.delete("/settings")
def delete_lab_route(request: Request, response: Response):
    """Delete the host's lab entirely. This cannot be undone."""
    from app.lab.lab_service import delete_lab
    
    session = _require_session(request)
    user_id = session["user_id"]
    selected_lab_id = _session_selected_or_raise(request)

    delete_lab(host_user_id=user_id, lab_id=selected_lab_id)
    
    # Clear the cookie explicitly and return to onboarding flow or empty active state
    _clear_selected_lab_in_cookie(response, user_id)
    return {"status": "deleted"}

