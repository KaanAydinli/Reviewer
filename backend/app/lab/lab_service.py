from __future__ import annotations

from uuid import uuid4

from fastapi import HTTPException, status

from .lab_schema import (
    LabMember,
    LabRecord,
    MembershipRecord,
    MyLabsResponse,
    UserRole,
    CurrentLabResponse,
)


labs: list[LabRecord] = []
memberships: list[MembershipRecord] = []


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
    for lab in labs:
        if lab.host_id == user_id:
            return lab
    return None


def _joined_lab_ids(user_id: str) -> list[str]:
    return [m.lab_id for m in memberships if m.user_id == user_id]


def get_user_role(user_id: str) -> UserRole:
    if _hosted_lab(user_id) is not None:
        return "host"
    return "attendee"


def get_joined_labs(user_id: str) -> list[LabRecord]:
    joined_ids = set(_joined_lab_ids(user_id))
    return [lab for lab in labs if lab.id in joined_ids]


def user_has_any_lab(user_id: str) -> bool:
    if _hosted_lab(user_id) is not None:
        return True
    return len(_joined_lab_ids(user_id)) > 0


def create_lab(user_id: str, name: str) -> LabRecord:
    # Role lock rule: attendees cannot become host later.
    if _hosted_lab(user_id) is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Host users can create only one lab.",
        )

    if len(_joined_lab_ids(user_id)) > 0:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Attendee users cannot create labs.",
        )

    lab = LabRecord(
        id=_new_lab_id(),
        name=name.strip() or "Untitled Lab",
        definition="A collaborative research lab.",
        host_id=user_id,
        invite_code=_new_invite_code(),
    )
    labs.append(lab)
    return lab


def join_lab(user_id: str, invite_code: str, display_name: str | None = None) -> LabRecord:
    if _hosted_lab(user_id) is not None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Host users cannot join other labs.",
        )

    lab = _find_lab_by_invite(invite_code)
    if lab is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Invalid invite code.",
        )

    for m in memberships:
        if m.user_id == user_id and m.lab_id == lab.id:
            return lab

    memberships.append(
        MembershipRecord(
            user_id=user_id,
            lab_id=lab.id,
            display_name=display_name.strip() if display_name else user_id,
        )
    )
    return lab


def get_my_labs(user_id: str, selected_lab_id: str | None = None) -> MyLabsResponse:
    hosted = _hosted_lab(user_id)
    joined = get_joined_labs(user_id)
    role = get_user_role(user_id)

    if selected_lab_id:
        if hosted and selected_lab_id == hosted.id:
            effective_selected = selected_lab_id
        elif any(l.id == selected_lab_id for l in joined):
            effective_selected = selected_lab_id
        else:
            effective_selected = hosted.id if hosted else (joined[0].id if joined else None)
    else:
        effective_selected = hosted.id if hosted else (joined[0].id if joined else None)

    return MyLabsResponse(
        role=role,
        hosted_lab=hosted,
        joined_labs=joined,
        selected_lab_id=effective_selected,
    )


def switch_selected_lab(user_id: str, selected_lab_id: str) -> LabRecord:
    hosted = _hosted_lab(user_id)

    if hosted is not None:
        if hosted.id != selected_lab_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Host users cannot switch to attendee labs.",
            )
        return hosted

    joined = get_joined_labs(user_id)
    for lab in joined:
        if lab.id == selected_lab_id:
            return lab

    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail="Selected lab is not in attendee memberships.",
    )


def _members_for_lab(lab: LabRecord) -> list[LabMember]:
    lab_members: list[LabMember] = [
        LabMember(user_id=lab.host_id, name=lab.host_id, role="host")
    ]

    for membership in memberships:
        if membership.lab_id == lab.id:
            lab_members.append(
                LabMember(
                    user_id=membership.user_id,
                    name=membership.display_name,
                    role="attendee",
                )
            )

    return lab_members


def get_current_lab(user_id: str, selected_lab_id: str | None = None) -> CurrentLabResponse:
    me = get_my_labs(user_id=user_id, selected_lab_id=selected_lab_id)
    if not me.selected_lab_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No selected lab found for user.",
        )

    lab = _find_lab_by_id(me.selected_lab_id)
    if not lab:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Selected lab not found.")

    return CurrentLabResponse(
        role=me.role,
        lab=lab,
        members=_members_for_lab(lab),
        can_manage=lab.host_id == user_id,
    )


def rename_lab(host_user_id: str, lab_id: str, new_name: str) -> LabRecord:
    lab = _find_lab_by_id(lab_id)
    if lab is None or lab.host_id != host_user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only host can rename lab.")

    lab.name = new_name.strip() or lab.name
    return lab


def update_lab_definition(host_user_id: str, lab_id: str, definition: str) -> LabRecord:
    lab = _find_lab_by_id(lab_id)
    if lab is None or lab.host_id != host_user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only host can update definition.")

    cleaned = definition.strip()
    if cleaned:
        lab.definition = cleaned
    return lab


def remove_attendee(host_user_id: str, lab_id: str, attendee_user_id: str) -> None:
    lab = _find_lab_by_id(lab_id)
    if lab is None or lab.host_id != host_user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only host can remove attendees.")

    memberships[:] = [
        m for m in memberships if not (m.user_id == attendee_user_id and m.lab_id == lab_id)
    ]


def regenerate_invite_code(host_user_id: str, lab_id: str) -> str:
    lab = _find_lab_by_id(lab_id)
    if lab is None or lab.host_id != host_user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only host can regenerate invite code.")

    lab.invite_code = _new_invite_code()
    return lab.invite_code
