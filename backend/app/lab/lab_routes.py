import base64
import json

from fastapi import APIRouter, HTTPException, Request, Response, status

from .lab_schema import (
    CreateLabRequest,
    JoinLabRequest,
    MyLabsResponse,
    SwitchLabRequest,
    CurrentLabResponse,
    RenameLabRequest,
    UpdateDefinitionRequest,
    RemoveMemberRequest,
    InviteCodeResponse,
)
from .lab_service import (
    create_lab,
    join_lab,
    get_my_labs,
    switch_selected_lab,
    get_current_lab,
    rename_lab,
    update_lab_definition,
    remove_attendee,
    regenerate_invite_code,
)

router = APIRouter(prefix="/labs", tags=["labs"])

SESSION_COOKIE_NAME = "lab_session"


def _encode_session(user_id: str, selected_lab_id: str | None) -> str:
    payload = {
        "user_id": user_id,
        "selected_lab_id": selected_lab_id,
    }
    return base64.urlsafe_b64encode(json.dumps(payload, separators=(",", ":")).encode("utf-8")).decode("utf-8")


def _decode_session(raw_cookie: str | None) -> dict[str, str | None] | None:
    if not raw_cookie:
        return None
    try:
        decoded = base64.urlsafe_b64decode(raw_cookie.encode("utf-8")).decode("utf-8")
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
        key=SESSION_COOKIE_NAME,
        value=_encode_session(user_id, selected_lab_id),
        httponly=True,
        samesite="lax",
        secure=False,
        max_age=60 * 60 * 24 * 14,
        path="/",
    )


def _require_user_id(request: Request, payload_user_id: str | None = None) -> str:
    if payload_user_id:
        return payload_user_id

    session = _decode_session(request.cookies.get(SESSION_COOKIE_NAME))
    if session and isinstance(session.get("user_id"), str):
        return session["user_id"]  # trust cookie session user

    header_user_id = request.headers.get("X-User-Id")
    if header_user_id:
        return header_user_id

    raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing user session.")


@router.post("/create")
def create_lab_route(payload: CreateLabRequest, request: Request, response: Response):
    user_id = _require_user_id(request, payload.user_id)
    lab = create_lab(user_id=user_id, name=payload.name)
    _set_session_cookie(response, user_id=user_id, selected_lab_id=lab.id)
    return {
        "lab": lab,
        "selected_lab_id": lab.id,
    }


@router.post("/join")
def join_lab_route(payload: JoinLabRequest, request: Request, response: Response):
    user_id = _require_user_id(request, payload.user_id)
    lab = join_lab(user_id=user_id, invite_code=payload.invite_code, display_name=payload.display_name)
    _set_session_cookie(response, user_id=user_id, selected_lab_id=lab.id)
    return {
        "lab": lab,
        "selected_lab_id": lab.id,
    }


@router.get("/my", response_model=MyLabsResponse)
def my_labs_route(request: Request, response: Response):
    session = _decode_session(request.cookies.get(SESSION_COOKIE_NAME))
    selected_lab_id = session.get("selected_lab_id") if session else None
    user_id = _require_user_id(request)

    result = get_my_labs(user_id=user_id, selected_lab_id=selected_lab_id)
    _set_session_cookie(response, user_id=user_id, selected_lab_id=result.selected_lab_id)
    return result


@router.post("/switch")
def switch_lab_route(payload: SwitchLabRequest, request: Request, response: Response):
    user_id = _require_user_id(request)
    lab = switch_selected_lab(user_id=user_id, selected_lab_id=payload.selected_lab_id)
    _set_session_cookie(response, user_id=user_id, selected_lab_id=lab.id)
    return {
        "selected_lab_id": lab.id,
        "lab": lab,
    }


@router.get("/current", response_model=CurrentLabResponse)
def current_lab_route(request: Request, response: Response):
    session = _decode_session(request.cookies.get(SESSION_COOKIE_NAME))
    selected_lab_id = session.get("selected_lab_id") if session else None
    user_id = _require_user_id(request)

    current = get_current_lab(user_id=user_id, selected_lab_id=selected_lab_id)
    _set_session_cookie(response, user_id=user_id, selected_lab_id=current.lab.id)
    return current


@router.post("/settings/rename")
def rename_lab_route(payload: RenameLabRequest, request: Request):
    session = _decode_session(request.cookies.get(SESSION_COOKIE_NAME))
    selected_lab_id = session.get("selected_lab_id") if session else None
    user_id = _require_user_id(request)

    if not selected_lab_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No selected lab in session.")

    lab = rename_lab(host_user_id=user_id, lab_id=selected_lab_id, new_name=payload.new_name)
    return {"lab": lab}


@router.post("/settings/definition")
def update_definition_route(payload: UpdateDefinitionRequest, request: Request):
    session = _decode_session(request.cookies.get(SESSION_COOKIE_NAME))
    selected_lab_id = session.get("selected_lab_id") if session else None
    user_id = _require_user_id(request)

    if not selected_lab_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No selected lab in session.")

    lab = update_lab_definition(host_user_id=user_id, lab_id=selected_lab_id, definition=payload.definition)
    return {"lab": lab}


@router.post("/settings/remove-member")
def remove_member_route(payload: RemoveMemberRequest, request: Request):
    session = _decode_session(request.cookies.get(SESSION_COOKIE_NAME))
    selected_lab_id = session.get("selected_lab_id") if session else None
    user_id = _require_user_id(request)

    if not selected_lab_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No selected lab in session.")

    remove_attendee(host_user_id=user_id, lab_id=selected_lab_id, attendee_user_id=payload.attendee_user_id)
    return {"status": "removed"}


@router.post("/settings/invite-code", response_model=InviteCodeResponse)
def regenerate_invite_route(request: Request):
    session = _decode_session(request.cookies.get(SESSION_COOKIE_NAME))
    selected_lab_id = session.get("selected_lab_id") if session else None
    user_id = _require_user_id(request)

    if not selected_lab_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No selected lab in session.")

    code = regenerate_invite_code(host_user_id=user_id, lab_id=selected_lab_id)
    return InviteCodeResponse(invite_code=code)
