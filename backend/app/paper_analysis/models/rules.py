from abc import ABC, abstractmethod
from dataclasses import dataclass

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

    @abstractmethod
    def check(self, context: CheckContext) -> RuleResult:
        raise NotImplementedError


@dataclass(slots=True)
class FormatRule(Rule, ABC):
    pass


@dataclass(slots=True)
class ReferenceRule(Rule, ABC):
    pass