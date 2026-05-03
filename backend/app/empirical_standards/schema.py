from __future__ import annotations

from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, Field


class StandardOut(BaseModel):
    id: UUID
    slug: str
    name: str
    description: str
    source_url: Optional[str] = None
    question_count: int


class QuestionOut(BaseModel):
    id: UUID
    standard_id: UUID
    standard_name: str
    standard_slug: str
    category: str
    prompt: str
    order_index: int


class AnswerOut(BaseModel):
    question_id: UUID
    answer: bool
    edited_by_author: bool


class ChecklistOut(BaseModel):
    paper_id: UUID
    standard_ids: list[UUID]
    ai_filled_at: Optional[datetime] = None
    ai_error: Optional[str] = None
    questions: list[QuestionOut]
    answers: list[AnswerOut]


class SelectStandardsRequest(BaseModel):
    standard_ids: list[UUID] = Field(default_factory=list)


class UpdateAnswersRequest(BaseModel):
    answers: list[AnswerOut]
