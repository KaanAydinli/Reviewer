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
    MembershipRecord,
    MyLabsResponse,
    UserRole,
    CurrentLabResponse,
)


from app.database import get_db_connection

# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------


def _new_lab_id() -> str:
    return f"lab-{uuid4().hex[:8]}"


def _new_invite_code() -> str:
    return uuid4().hex[:6].upper()


def _find_lab_by_id(lab_id: str) -> LabRecord | None:
    conn = get_db_connection()
    row = conn.execute("SELECT * FROM labs WHERE id = ?", (lab_id,)).fetchone()
    if row:
        cnt = conn.execute("SELECT count(*) FROM memberships WHERE lab_id = ?", (lab_id,)).fetchone()[0]
        conn.close()
        lab = LabRecord(**dict(row))
        lab.member_count = 1 + cnt
        return lab
    conn.close()
    return None


def _find_lab_by_name(name: str) -> LabRecord | None:
    normalized = name.strip().lower()
    conn = get_db_connection()
    row = conn.execute("SELECT * FROM labs WHERE lower(name) = ?", (normalized,)).fetchone()
    if row:
        lab_id = row["id"]
        cnt = conn.execute("SELECT count(*) FROM memberships WHERE lab_id = ?", (lab_id,)).fetchone()[0]
        conn.close()
        lab = LabRecord(**dict(row))
        lab.member_count = 1 + cnt
        return lab
    conn.close()
    return None


def _find_lab_by_invite(invite_code: str) -> LabRecord | None:
    normalized = invite_code.strip().upper()
    conn = get_db_connection()
    row = conn.execute("SELECT * FROM labs WHERE invite_code = ?", (normalized,)).fetchone()
    if row:
        lab_id = row["id"]
        cnt = conn.execute("SELECT count(*) FROM memberships WHERE lab_id = ?", (lab_id,)).fetchone()[0]
        conn.close()
        lab = LabRecord(**dict(row))
        lab.member_count = 1 + cnt
        return lab
    conn.close()
    return None


def _hosted_lab(user_id: str) -> LabRecord | None:
    """Return the lab the user hosts, or None."""
    conn = get_db_connection()
    row = conn.execute("SELECT * FROM labs WHERE host_id = ?", (user_id,)).fetchone()
    if row:
        lab_id = row["id"]
        cnt = conn.execute("SELECT count(*) FROM memberships WHERE lab_id = ?", (lab_id,)).fetchone()[0]
        conn.close()
        lab = LabRecord(**dict(row))
        lab.member_count = 1 + cnt
        return lab
    conn.close()
    return None


def _joined_lab_ids(user_id: str) -> list[str]:
    conn = get_db_connection()
    rows = conn.execute("SELECT lab_id FROM memberships WHERE user_id = ?", (user_id,)).fetchall()
    conn.close()
    return [row["lab_id"] for row in rows]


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
    conn = get_db_connection()
    rows = conn.execute("""
        SELECT l.*, 
        (SELECT count(*) FROM memberships m2 WHERE m2.lab_id = l.id) as attendee_count 
        FROM labs l
        JOIN memberships m ON l.id = m.lab_id
        WHERE m.user_id = ?
    """, (user_id,)).fetchall()
    conn.close()
    
    results = []
    for row in rows:
        lrp = LabRecordPublic.from_record(LabRecord(**dict(row)))
        lrp.member_count = 1 + row["attendee_count"]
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


def create_lab(user_id: str, name: str, display_name: str | None = None) -> LabRecord:
    """
    Rules:
    - A user can own at most ONE lab.
    - A user who has joined any lab (attendee) cannot become a host.
    - Lab names must be UNIQUE (case-insensitive).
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
    
    # 🚨 PREVENT DUPLICATE NAMES
    if _find_lab_by_name(name) is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"A lab with name '{name}' already exists. Please choose a unique name.",
        )

    lab = LabRecord(
        id=_new_lab_id(),
        name=name.strip() or "Untitled Lab",
        definition="A collaborative research lab.",
        host_id=user_id,
        host_display_name=display_name.strip() if display_name else user_id,
        invite_code=_new_invite_code(),
    )
    
    conn = get_db_connection()
    conn.execute("""
        INSERT INTO labs (id, name, definition, host_id, host_display_name, invite_code, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    """, (lab.id, lab.name, lab.definition, lab.host_id, lab.host_display_name, lab.invite_code, lab.created_at))
    conn.commit()
    conn.close()
    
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
    conn = get_db_connection()
    existing = conn.execute(
        "SELECT 1 FROM memberships WHERE user_id = ? AND lab_id = ?", (user_id, lab.id)
    ).fetchone()
    
    if existing:
        conn.close()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You are already a member of this lab.",
        )

    conn.execute(
        "INSERT INTO memberships (user_id, lab_id, display_name) VALUES (?, ?, ?)",
        (user_id, lab.id, display_name.strip() if display_name else user_id)
    )
    conn.commit()
    conn.close()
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

    conn = get_db_connection()
    conn.execute("DELETE FROM memberships WHERE user_id = ? AND lab_id = ?", (user_id, lab_id))
    conn.commit()
    conn.close()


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
        
    result: list[LabMember] = [
        LabMember(
            user_id=lab.host_id,
            name=lab.host_display_name,
            role="host",
            joined_at=lab.created_at,
            is_me=(lab.host_id == request_user_id)
        )
    ]
    
    conn = get_db_connection()
    members = conn.execute("SELECT * FROM memberships WHERE lab_id = ? ORDER BY joined_at", (lab_id,)).fetchall()
    conn.close()
    
    for m in members:
        result.append(
            LabMember(
                user_id=m["user_id"],
                name=m["display_name"],
                role="attendee",
                joined_at=datetime.fromisoformat(m["joined_at"]) if isinstance(m["joined_at"], str) else m["joined_at"],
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
        paper_count=0,       # TODO: Connect to actual papers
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
            if _find_lab_by_name(stripped) and _find_lab_by_name(stripped).id != lab_id:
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
        conn = get_db_connection()
        fields = ", ".join([f"{k} = ?" for k in updates.keys()])
        conn.execute(f"UPDATE labs SET {fields} WHERE id = ?", (*updates.values(), lab_id))
        conn.commit()
        conn.close()

    return lab


def remove_attendee(host_user_id: str, lab_id: str, attendee_user_id: str) -> None:
    _require_host(host_user_id, lab_id)
    conn = get_db_connection()
    cur = conn.execute("DELETE FROM memberships WHERE user_id = ? AND lab_id = ?", (attendee_user_id, lab_id))
    affected = cur.rowcount
    conn.commit()
    conn.close()
    
    if affected == 0:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Attendee not found in this lab.",
        )


def regenerate_invite_code(host_user_id: str, lab_id: str) -> str:
    lab = _require_host(host_user_id, lab_id)
    new_code = _new_invite_code()
    
    conn = get_db_connection()
    conn.execute("UPDATE labs SET invite_code = ? WHERE id = ?", (new_code, lab_id))
    conn.commit()
    conn.close()
    
    return new_code

def delete_lab(host_user_id: str, lab_id: str) -> None:
    """Delete a lab and all its attendees."""
    _require_host(host_user_id, lab_id)
    conn = get_db_connection()
    conn.execute("DELETE FROM memberships WHERE lab_id = ?", (lab_id,))
    conn.execute("DELETE FROM labs WHERE id = ?", (lab_id,))
    conn.commit()
    conn.close()
