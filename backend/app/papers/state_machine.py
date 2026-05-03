"""Strict state machine for the paper review workflow.

Transitions are deterministic. The only "non-linear" transition is
``restart_round`` which jumps any state back to WAITING_FOR_REVIEW
(and increments ``round`` in the same DB write).

Concurrency is enforced via conditional updates at the repository
layer — the state machine here is the in-process guard that
prevents typo-level mistakes.
"""
from __future__ import annotations

from .enums import PaperStatus

ALLOWED: dict[PaperStatus, set[PaperStatus]] = {
    PaperStatus.WAITING_FOR_REVIEW: {PaperStatus.REVIEW_IN_PROGRESS},
    PaperStatus.REVIEW_IN_PROGRESS: {PaperStatus.RATE_REVIEWERS},
    PaperStatus.RATE_REVIEWERS: {PaperStatus.CITATION_CHECK},
    PaperStatus.CITATION_CHECK: {PaperStatus.AI_REVIEW},
    PaperStatus.AI_REVIEW: {PaperStatus.AI_CHECKLIST},
    PaperStatus.AI_CHECKLIST: {PaperStatus.REVIEW_DONE},
    PaperStatus.REVIEW_DONE: {PaperStatus.READY_TO_SUBMIT},
    PaperStatus.READY_TO_SUBMIT: set(),  # terminal except via restart_round
}


def can_transition(current: PaperStatus, target: PaperStatus) -> bool:
    return target in ALLOWED.get(current, set())


def assert_transition(current: PaperStatus, target: PaperStatus) -> None:
    if not can_transition(current, target):
        raise ValueError(
            f"Illegal transition {current.value} → {target.value}"
        )
