from pydantic import BaseModel
from typing import Literal

UserRole = Literal["host", "attendee"]


class LabRecord(BaseModel):
    id: str
    name: str
    definition: str
    host_id: str
    invite_code: str


class MembershipRecord(BaseModel):
    user_id: str
    lab_id: str
    display_name: str


class CreateLabRequest(BaseModel):
    user_id: str
    name: str


class JoinLabRequest(BaseModel):
    user_id: str
    invite_code: str
    display_name: str | None = None


class SwitchLabRequest(BaseModel):
    selected_lab_id: str


class LabMember(BaseModel):
    user_id: str
    name: str
    role: Literal["host", "attendee"]


class CurrentLabResponse(BaseModel):
    role: UserRole
    lab: LabRecord
    members: list[LabMember]
    can_manage: bool


class RenameLabRequest(BaseModel):
    new_name: str


class UpdateDefinitionRequest(BaseModel):
    definition: str


class RemoveMemberRequest(BaseModel):
    attendee_user_id: str


class InviteCodeResponse(BaseModel):
    invite_code: str


class MyLabsResponse(BaseModel):
    role: UserRole
    hosted_lab: LabRecord | None
    joined_labs: list[LabRecord]
    selected_lab_id: str | None = None
