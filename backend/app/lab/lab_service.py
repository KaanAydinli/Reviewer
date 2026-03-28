"""
Lab service — pure business logic, no HTTP concerns.

Design principles:
- Role is ALWAYS derived from data (never from session/cookie).
- Identity (user_id) is passed in by the route layer after resolving from the session.
- No FastAPI imports except HTTPException.
- Structured for easy migration to a database: replace list lookups with DB queries.
"""
from __future__ import annotations

from uuid import uuid4

from fastapi import HTTPException, status

from .lab_schema import (
    LabMember,
    LabRecord,
    LabRecordPublic,
    MembershipRecord,
    MyLabsResponse,
    UserRole,
    CurrentLabResponse,
)


# ---------------------------------------------------------------------------
# In-memory stores — replace with DB session/repository when ready
# ---------------------------------------------------------------------------

labs: list[LabRecord] = []
memberships: list[MembershipRecord] = []


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------


def _new_lab_id() -> str:
    return f"lab-{uuid4().hex[:8]}"


def _new_invite_code() -> str:
    return uuid4().hex[:6].upper()


def _find_lab_by_id(lab_id: str) -> LabRecord | None:
    for lab in labs:
        if lab.id == lab_id:
            return lab
    return None


def _find_lab_by_invite(invite_code: str) -> LabRecord | None:
    normalized = invite_code.strip().upper()
    for lab in labs:
        if lab.invite_code.upper() == normalized:
            return lab
    return None


def _hosted_lab(user_id: str) -> LabRecord | None:
    """Return the lab the user hosts, or None."""
    for lab in labs:
        if lab.host_id == user_id:
            return lab
    return None


def _memberships_for_user(user_id: str) -> list[MembershipRecord]:
    return [m for m in memberships if m.user_id == user_id]


def _joined_lab_ids(user_id: str) -> list[str]:
    return [m.lab_id for m in _memberships_for_user(user_id)]


# ---------------------------------------------------------------------------
# Role derivation — single source of truth
# ---------------------------------------------------------------------------


def get_user_role(user_id: str) -> UserRole:
    """
    Role is derived purely from data:
      - If the user owns any lab  → 'host'
      - Otherwise                 → 'attendee'
    """
    if _hosted_lab(user_id) is not None:
        return "host"
    return "attendee"


# ---------------------------------------------------------------------------
# Read queries
# ---------------------------------------------------------------------------


def get_joined_labs(user_id: str) -> list[LabRecordPublic]:
    joined_ids = set(_joined_lab_ids(user_id))
    return [LabRecordPublic.from_record(lab) for lab in labs if lab.id in joined_ids]


def user_has_any_lab(user_id: str) -> bool:
    if _hosted_lab(user_id) is not None:
        return True
    return len(_joined_lab_ids(user_id)) > 0


def get_my_labs(user_id: str, selected_lab_id: str | None = None) -> MyLabsResponse:
    hosted = _hosted_lab(user_id)
    joined = get_joined_labs(user_id)
    role = get_user_role(user_id)

    # Resolve the effective selected lab:
    #  1. Use cookie value if it's valid for this user
    #  2. Fall back to hosted lab, then first joined
    if selected_lab_id:
        valid = (hosted and selected_lab_id == hosted.id) or any(
            l.id == selected_lab_id for l in joined
        )
        effective_selected = selected_lab_id if valid else None
    else:
        effective_selected = None

    if not effective_selected:
        effective_selected = hosted.id if hosted else (joined[0].id if joined else None)

    return MyLabsResponse(
        role=role,
        hosted_lab=hosted,
        joined_labs=joined,
        selected_lab_id=effective_selected,
    )


# ---------------------------------------------------------------------------
# Write commands
# ---------------------------------------------------------------------------


def create_lab(user_id: str, name: str, display_name: str | None = None) -> LabRecord:
    """
    Rules:
    - A user can own at most ONE lab.
    - A user who has joined any lab (attendee) cannot become a host.
    """
    if _hosted_lab(user_id) is not None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You already own a lab. A host can only create one lab.",
        )

    if len(_joined_lab_ids(user_id)) > 0:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Attendees cannot create labs. Your role is fixed once set.",
        )

    lab = LabRecord(
        id=_new_lab_id(),
        name=name.strip() or "Untitled Lab",
        definition="A collaborative research lab.",
        host_id=user_id,
        host_display_name=display_name.strip() if display_name else user_id,
        invite_code=_new_invite_code(),
    )
    labs.append(lab)
    return lab


def join_lab(user_id: str, invite_code: str, display_name: str | None = None) -> LabRecord:
    """
    Rules:
    - A host cannot join any lab.
    - An attendee can join multiple labs (idempotent if already joined).
    """
    if _hosted_lab(user_id) is not None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Hosts cannot join other labs. Your role is fixed once set.",
        )

    lab = _find_lab_by_invite(invite_code)
    if lab is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Invalid invite code.",
        )

    # Idempotent — return silently if already a member
    for m in memberships:
        if m.user_id == user_id and m.lab_id == lab.id:
            return lab

    memberships.append(
        MembershipRecord(
            user_id=user_id,
            lab_id=lab.id,
            display_name=(display_name.strip() if display_name else user_id),
        )
    )
    return lab


def leave_lab(user_id: str, lab_id: str) -> None:
    """
    Attendee leaves a specific lab.
    - Hosts cannot leave their own lab (they must delete it — not implemented yet).
    - Silently succeeds if the user was not a member.
    """
    hosted = _hosted_lab(user_id)
    if hosted and hosted.id == lab_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Hosts cannot leave their own lab.",
        )

    memberships[:] = [
        m for m in memberships if not (m.user_id == user_id and m.lab_id == lab_id)
    ]


def switch_selected_lab(user_id: str, selected_lab_id: str) -> LabRecord:
    hosted = _hosted_lab(user_id)

    if hosted is not None:
        if hosted.id != selected_lab_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Hosts can only select their own lab.",
            )
        return hosted

    joined = get_joined_labs(user_id)
    for lab_public in joined:
        if lab_public.id == selected_lab_id:
            # Return full record (needed for cookie/session update)
            full = _find_lab_by_id(selected_lab_id)
            if full:
                return full

    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail="Selected lab not found in your memberships.",
    )


# ---------------------------------------------------------------------------
# Current lab
# ---------------------------------------------------------------------------


def _members_for_lab(lab: LabRecord) -> list[LabMember]:
    """Build member list: host first, then attendees in join order."""
    result: list[LabMember] = [
        LabMember(
            user_id=lab.host_id,
            name=lab.host_display_name,
            role="host",
            joined_at=lab.created_at,
        )
    ]
    for m in memberships:
        if m.lab_id == lab.id:
            result.append(
                LabMember(
                    user_id=m.user_id,
                    name=m.display_name,
                    role="attendee",
                    joined_at=m.joined_at,
                )
            )
    return result


def get_current_lab(user_id: str, selected_lab_id: str | None = None) -> CurrentLabResponse:
    me = get_my_labs(user_id=user_id, selected_lab_id=selected_lab_id)
    if not me.selected_lab_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No lab found for this user.",
        )

    lab = _find_lab_by_id(me.selected_lab_id)
    if not lab:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lab not found.")

    members = _members_for_lab(lab)
    is_host = lab.host_id == user_id

    # Return full record to host, public record to attendees
    lab_payload = lab if is_host else LabRecordPublic.from_record(lab)

    return CurrentLabResponse(
        role=me.role,
        lab=lab_payload,
        members=members,
        can_manage=is_host,
        member_count=len(members),
    )


# ---------------------------------------------------------------------------
# Host-only management
# ---------------------------------------------------------------------------


def _require_host(user_id: str, lab_id: str) -> LabRecord:
    """Helper: fetch lab and assert caller is host. Raises 403 otherwise."""
    lab = _find_lab_by_id(lab_id)
    if lab is None or lab.host_id != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the host of this lab can perform this action.",
        )
    return lab


def update_lab_settings(
    host_user_id: str, lab_id: str, name: str | None, definition: str | None
) -> LabRecord:
    """Consolidated settings update — PATCH semantics (only update provided fields)."""
    lab = _require_host(host_user_id, lab_id)

    if name is not None:
        stripped = name.strip()
        if stripped:
            lab.name = stripped

    if definition is not None:
        stripped = definition.strip()
        if stripped:
            lab.definition = stripped

    return lab


def remove_attendee(host_user_id: str, lab_id: str, attendee_user_id: str) -> None:
    _require_host(host_user_id, lab_id)
    memberships[:] = [
        m for m in memberships if not (m.user_id == attendee_user_id and m.lab_id == lab_id)
    ]


def regenerate_invite_code(host_user_id: str, lab_id: str) -> str:
    lab = _require_host(host_user_id, lab_id)
    lab.invite_code = _new_invite_code()
    return lab.invite_code

def delete_lab(host_user_id: str, lab_id: str) -> None:
    """Delete a lab and all its attendees."""
    _require_host(host_user_id, lab_id)
    memberships[:] = [m for m in memberships if m.lab_id != lab_id]
    from app.lab.lab_service import labs
    labs[:] = [l for l in labs if l.id != lab_id]
