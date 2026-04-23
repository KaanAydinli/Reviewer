"""
Pydantic schemas for the lab management system.

Design notes:
- `LabRecord`       → full record, returned to HOSTS only (contains invite_code)
- `LabRecordPublic` → safe to return to ATTENDEES (no invite_code)
- No `user_id` in any request body — identity always comes from the session cookie.
"""
from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

UserRole = Literal["host", "attendee"]


# ---------------------------------------------------------------------------
# Core data records (in-memory storage shapes)
# ---------------------------------------------------------------------------


class LabRecord(BaseModel):
    """Full lab record — only returned to the HOST of this lab."""

    id: str
    name: str = Field(..., description="The editable name of the lab")
    definition: str = Field(..., description="What the lab is investigating")
    host_id: str
    host_display_name: str
    invite_code: str
    member_count: int = 0
    paper_count: int = 0
    created_at: datetime = Field(default_factory=datetime.utcnow)


class LabRecordPublic(BaseModel):
    """Safe lab representation — returned to attendees (no invite_code)."""

    id: str
    name: str
    definition: str
    host_id: str
    member_count: int = 0
    paper_count: int = 0
    created_at: datetime

    @classmethod
    def from_record(cls, lab: LabRecord) -> "LabRecordPublic":
        return cls(
            id=lab.id,
            name=lab.name,
            definition=lab.definition,
            host_id=lab.host_id,
            created_at=lab.created_at,
        )


class MembershipRecord(BaseModel):
    user_id: str
    lab_id: str
    display_name: str
    joined_at: datetime = Field(default_factory=datetime.utcnow)


# ---------------------------------------------------------------------------
# Request bodies — NO user_id field; identity resolved from session cookie
# ---------------------------------------------------------------------------


class CreateLabRequest(BaseModel):
    host_user_id: str = Field(..., description="User ID of the host being assigned to the lab")
    name: str = Field(default="", description="Name of the lab to create")
    display_name: str | None = Field(default=None, description="Host's display name")


class JoinLabRequest(BaseModel):
    invite_code: str
    display_name: str | None = None


class SwitchLabRequest(BaseModel):
    selected_lab_id: str


class UpdateSettingsRequest(BaseModel):
    """PATCH /labs/settings — partial update; both fields are optional."""

    name: str | None = None
    definition: str | None = None


class RemoveMemberRequest(BaseModel):
    attendee_user_id: str


# ---------------------------------------------------------------------------
# Response shapes
# ---------------------------------------------------------------------------


class LabMember(BaseModel):
    user_id: str
    name: str
    role: Literal["host", "attendee"]
    joined_at: datetime
    is_me: bool = False


class MyLabsResponse(BaseModel):
    role: UserRole
    hosted_lab: LabRecord | None           # full record (host can see invite_code)
    joined_labs: list[LabRecordPublic]     # public records (no invite_code)
    selected_lab_id: str | None = None


class CurrentLabResponse(BaseModel):
    role: UserRole
    lab: LabRecord | LabRecordPublic       # LabRecord for host, Public for attendee
    members: list[LabMember]
    can_manage: bool
    member_count: int
    paper_count: int = 0
    active_projects: int = 0


class InviteCodeResponse(BaseModel):
    invite_code: str
    invite_link: str


class InviteLinkResponse(BaseModel):
    invite_link: str
    invite_code: str
