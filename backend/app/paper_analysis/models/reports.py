from dataclasses import dataclass, field

from .enums import Severity


@dataclass(slots=True)
class Violation:
    message: str
    severity: Severity
    location: str = ""
    rule_id: str = ""
    suggestion: str = ""


@dataclass(slots=True)
class RuleResult:
    rule_id: str
    passed: bool
    violations: list[Violation] = field(default_factory=list)


@dataclass(slots=True)
class CheckReport:
    rule_results: list[RuleResult] = field(default_factory=list)
    violations: list[Violation] = field(default_factory=list)
    summary: str = ""


@dataclass(slots=True)
class FormatReport(CheckReport):
    pass


@dataclass(slots=True)
class ReferenceReport(CheckReport):
    pass