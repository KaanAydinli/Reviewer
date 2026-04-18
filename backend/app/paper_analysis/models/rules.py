from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import TYPE_CHECKING

from .enums import RuleCategory
from .paper import Paper
from .profiles import VenueProfile
from .reports import RuleResult

if TYPE_CHECKING:
    from .project import OverleafProject


@dataclass(slots=True)
class CheckContext:
    paper: Paper
    venue_profile: VenueProfile
    project: OverleafProject | None = None


@dataclass(slots=True)
class Rule(ABC):
    rule_id: str
    description: str
    enabled: bool = True

    @property
    @abstractmethod
    def category(self) -> RuleCategory:
        raise NotImplementedError

    @abstractmethod
    def check(self, context: CheckContext) -> RuleResult:
        raise NotImplementedError


@dataclass(slots=True)
class FormatRule(Rule, ABC):
    @property
    def category(self) -> RuleCategory:
        return RuleCategory.FORMAT


@dataclass(slots=True)
class ReferenceRule(Rule, ABC):
    @property
    def category(self) -> RuleCategory:
        return RuleCategory.REFERENCE
