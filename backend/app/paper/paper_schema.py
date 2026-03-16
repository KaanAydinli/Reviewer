from enum import Enum
from pydantic import BaseModel
from typing import List, Optional

class PaperStatus(str, Enum):
    draft = "draft"
    waiting_review = "waiting_review"
    in_progress = "in_progress" # Being reviewed
    review_done = "review_done"
    published = "published"

class PaperRole(str, Enum):
    author = "author"
    reviewer = "reviewer"
    host = "host"

class Reviewer(BaseModel):
    name: str
    avatar: str
    reviewComplete: bool = False

class PaperBase(BaseModel):
    title: str
    status: PaperStatus
    overleafUrl: str
    reviewers: List[Reviewer] = []
    abstract: Optional[str] = None

class PaperCreate(PaperBase):
    pass

class Paper(PaperBase):
    id: str

class PaperStatusTransitionRequest(BaseModel):
    new_status: PaperStatus
    user_role: PaperRole # simulating auth role
