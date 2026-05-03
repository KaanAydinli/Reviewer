"""
Lab service — pure business logic, no HTTP concerns.

Design principles:
- Role is ALWAYS derived from data (never from session/cookie).
- Identity (user_id) is passed in by the route layer after resolving from the session.
- No FastAPI imports except HTTPException.
- Structured for easy migration to a database: replace list lookups with DB queries.
"""
from __future__ import annotations

from datetime import datetime
from uuid import uuid4

from fastapi import HTTPException, status

from .lab_schema import (
    LabMember,
    LabRecord,
    LabRecordPublic,
    MyLabsResponse,
    UserRole,
    CurrentLabResponse,
)

from app.db.lab_repository import (
    delete_lab as repo_delete_lab,
    delete_membership,
    delete_memberships_by_lab,
    get_lab_by_host_id,
    get_lab_by_id,
    get_lab_by_invite_code,
    get_lab_by_name_case_insensitive,
    get_membership,
    get_all_labs_raw,
    insert_lab,
    insert_membership,
    list_memberships_by_lab,
    list_memberships_by_user,
    update_lab,
)

from app.db.paper_repository import count_papers

# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------


def _new_lab_id() -> str:
    return str(uuid4())


def _new_invite_code() -> str:
    return uuid4().hex[:6].upper()


def _parse_datetime(value: object) -> datetime:
    if isinstance(value, datetime):
        return value
    if isinstance(value, str):
        # Python 3.10's fromisoformat only handles 0, 3, or 6 fractional digits.
        # Supabase can return 5 or 7 digits, so we normalize to exactly 6.
        import re
        normalized = re.sub(
            r'\.(\d+)',
            lambda m: '.' + (m.group(1) + '000000')[:6],
            value.replace('Z', '+00:00'),
        )
        return datetime.fromisoformat(normalized)
    return datetime.utcnow()


def _to_lab_record(row: dict) -> LabRecord:
    payload = dict(row)
    payload["created_at"] = _parse_datetime(payload.get("created_at"))
    return LabRecord(**payload)


def _lab_with_member_count(row: dict) -> LabRecord:
    lab = _to_lab_record(row)
    memberships = list_memberships_by_lab(lab.id).data or []
    lab.member_count = 1 + len(memberships)
    lab.paper_count = count_papers(lab.id)
    return lab


def _find_lab_by_id(lab_id: str) -> LabRecord | None:
    result = get_lab_by_id(lab_id)
    row = (result.data or [None])[0]
    if not row:
        return None
    return _lab_with_member_count(row)


def _find_lab_by_name(name: str) -> LabRecord | None:
    normalized = name.strip()
    result = get_lab_by_name_case_insensitive(normalized)
    row = (result.data or [None])[0]
    if not row:
        return None
    return _lab_with_member_count(row)


def _find_lab_by_invite(invite_code: str) -> LabRecord | None:
    normalized = invite_code.strip().upper()
    result = get_lab_by_invite_code(normalized)
    row = (result.data or [None])[0]
    if not row:
        return None
    return _lab_with_member_count(row)


def _hosted_lab(user_id: str) -> LabRecord | None:
    """Return the lab the user hosts, or None."""
    result = get_lab_by_host_id(user_id)
    row = (result.data or [None])[0]
    if not row:
        return None
    return _lab_with_member_count(row)


def _joined_lab_ids(user_id: str) -> list[str]:
    rows = list_memberships_by_user(user_id).data or []
    return [row["lab_id"] for row in rows]


def _get_or_update_user_name(user_id: str, requested_name: str | None = None) -> str:
    """
    Ensures we have a human-readable name for a user.
    1. If a name is explicitly provided (e.g. from Admin or Join form), use it.
    2. Otherwise, check the users table for display_name.
    3. If users table is empty, use email prefix or fallback to user_id.
    4. If we found/received a name and users.display_name is empty, update it.
    """
    from app.db.auth_repository import get_user_by_id, update_user_profile
    user = get_user_by_id(user_id)
    
    import re
    UUID_PATTERN = re.compile(r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$', re.I)
    
    # If the provided name is a UUID, treat it as None
    if requested_name and UUID_PATTERN.match(str(requested_name)):
        requested_name = None
        
    # Priority: explicit name > current profile name > email prefix > user_id
    final_name = requested_name
    if (not final_name or UUID_PATTERN.match(str(final_name))) and user:
        final_name = user.display_name or user.email.split('@')[0]
        
    if not final_name or UUID_PATTERN.match(str(final_name)):
        final_name = user_id
        
    # Update profile if it was empty and we have something better
    if user and not user.display_name and not UUID_PATTERN.match(str(final_name)):
        update_user_profile(user_id, {"display_name": final_name})
        
    return final_name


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
    memberships = list_memberships_by_user(user_id).data or []

    results = []
    for membership in memberships:
        lab = _find_lab_by_id(membership["lab_id"])
        if not lab:
            continue
        lrp = LabRecordPublic.from_record(lab)
        lrp.member_count = lab.member_count
        lrp.paper_count = lab.paper_count
        results.append(lrp)
    return results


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


def create_lab(
    user_id: str,
    name: str,
    display_name: str | None = None,
    definition: str | None = None,
    admin_override: bool = False,
) -> LabRecord:
    """
    Create a new lab owned by user_id.

    The normal rules are:
      - One lab per user (strict).
      - If someone already joined a lab as an attendee, they can't flip to host.

    When admin_override=True (only passed from admin routes), the attendee
    check is skipped.
    """
    # 1. Normalize and validate name
    name = name.strip()
    if not name:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Lab name cannot be empty or whitespace only.",
        )

    # 2. Check if host already owns a lab
    if _hosted_lab(user_id) is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This host already owns a lab.",
        )

    # Only block attendees from becoming hosts when this is a regular (non-admin) request.
    if not admin_override and len(_joined_lab_ids(user_id)) > 0:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Attendees cannot create labs. Your role is fixed once set.",
        )
    
    # 3. PREVENT DUPLICATE NAMES (Case-Insensitive)
    if _find_lab_by_name(name) is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A lab with this name already exists.",
        )

    host_name = _get_or_update_user_name(user_id, display_name)

    lab = LabRecord(
        id=_new_lab_id(),
        name=name,
        definition=(definition or "").strip() or "A collaborative research lab.",
        host_id=user_id,
        host_display_name=host_name,
        invite_code=_new_invite_code(),
    )

    insert_lab(
        {
            "id": lab.id,
            "name": lab.name,
            "definition": lab.definition,
            "host_id": lab.host_id,
            "host_display_name": lab.host_display_name,
            "invite_code": lab.invite_code,
            "created_at": lab.created_at.isoformat(),
        }
    )
    
    return lab


def admin_update_lab_name(lab_id: str, new_name: str) -> LabRecord:
    """
    Admin-only feature to update a lab's name.
    Validates case-insensitive uniqueness and non-empty name.
    """
    lab = _find_lab_by_id(lab_id)
    if not lab:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Lab not found.",
        )

    new_name = new_name.strip()
    if not new_name:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Lab name cannot be empty.",
        )

    # Case-insensitive uniqueness check
    existing = _find_lab_by_name(new_name)
    if existing and existing.id != lab_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A lab with this name already exists.",
        )

    update_lab(lab_id, {"name": new_name})
    lab.name = new_name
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

    existing = (get_membership(user_id, lab.id).data or [None])[0]
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You are already a member of this lab.",
        )

    user_name = _get_or_update_user_name(user_id, display_name)

    insert_membership(
        {
            "user_id": user_id,
            "lab_id": lab.id,
            "display_name": user_name,
        }
    )
    return lab


def leave_lab(user_id: str, lab_id: str) -> None:
    """
    Attendee leaves a specific lab.
    - Hosts cannot leave their own lab.
    """
    hosted = _hosted_lab(user_id)
    if hosted and hosted.id == lab_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Hosts cannot leave their own lab.",
        )

    delete_membership(user_id, lab_id)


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


def _members_for_lab(lab_id: str, request_user_id: str) -> list[LabMember]:
    """Build member list: host first, then attendees in join order."""
    lab = _find_lab_by_id(lab_id)
    if not lab:
        return []
    
    from app.db.auth_repository import get_user_by_id
    host_user = get_user_by_id(lab.host_id)
    host_email = host_user.email if host_user else None
        
    result: list[LabMember] = [
        LabMember(
            user_id=lab.host_id,
            name=lab.host_display_name,
            email=host_email,
            role="host",
            joined_at=lab.created_at,
            is_me=(lab.host_id == request_user_id)
        )
    ]
    
    members = list_memberships_by_lab(lab_id).data or []
    
    for m in members:
        # Resolve the name properly if it's missing or a UUID
        resolved_name = _get_or_update_user_name(m["user_id"], m.get("display_name"))
        
        # Email comes from the joined 'users' table
        email = m.get("users", {}).get("email")
        
        result.append(
            LabMember(
                user_id=m["user_id"],
                name=resolved_name,
                email=email,
                role="attendee",
                joined_at=_parse_datetime(m.get("joined_at")),
                is_me=(m["user_id"] == request_user_id)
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

    members = _members_for_lab(lab.id, user_id)
    is_host = lab.host_id == user_id

    # Return full record to host, public record to attendees
    lab_payload = lab if is_host else LabRecordPublic.from_record(lab)

    return CurrentLabResponse(
        role=me.role,
        lab=lab_payload,
        members=members,
        can_manage=is_host,
        member_count=len(members),
        paper_count=lab.paper_count,
        active_projects=0,   # TODO: Connect to actual projects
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

    updates = {}
    if name is not None:
        stripped = name.strip()
        if stripped:
            existing = _find_lab_by_name(stripped)
            if existing and existing.id != lab_id:
                 raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"A lab with name '{stripped}' already exists.",
                )
            updates["name"] = stripped
            lab.name = stripped

    if definition is not None:
        stripped = definition.strip()
        if stripped:
            updates["definition"] = stripped
            lab.definition = stripped

    if updates:
        update_lab(lab_id, updates)

    return lab


def remove_attendee(host_user_id: str, lab_id: str, attendee_user_id: str) -> None:
    _require_host(host_user_id, lab_id)
    existing = (get_membership(attendee_user_id, lab_id).data or [None])[0]
    if existing:
        delete_membership(attendee_user_id, lab_id)
        return
    
    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail="Attendee not found in this lab.",
    )


def regenerate_invite_code(host_user_id: str, lab_id: str) -> str:
    _require_host(host_user_id, lab_id)
    new_code = _new_invite_code()

    update_lab(lab_id, {"invite_code": new_code})
    
    return new_code


def delete_lab(host_user_id: str, lab_id: str) -> None:
    """Delete a lab and all its attendees and scores."""
    from app.db.score_repository import delete_scores_by_lab
    _require_host(host_user_id, lab_id)
    delete_memberships_by_lab(lab_id)
    delete_scores_by_lab(lab_id)
    repo_delete_lab(lab_id)


#
# Admin read helpers — exposed to admin routes only, never called from
# user-facing endpoints.
#


def get_all_labs() -> list[LabRecord]:
    """Fetches every lab in the system. Intended for the admin overview only."""
    result = get_all_labs_raw()
    rows = result.data or []
    return [_lab_with_member_count(row) for row in rows]
