from abc import ABC, abstractmethod
from dataclasses import dataclass

from .enums import RuleCategory
from .paper import Paper
from .profiles import VenueProfile
from .reports import RuleResult


@dataclass(slots=True)
class CheckContext:
    paper: Paper
    venue_profile: VenueProfile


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
