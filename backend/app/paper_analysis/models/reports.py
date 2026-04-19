from dataclasses import dataclass, field

from .enums import Severity


@dataclass(slots=True)
class Violation:
    message: str
    severity: Severity
    location: str = ""
    rule_id: str = ""
    suggestion: str = ""
    start_line: int | None = None
    end_line: int | None = None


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
    total_rules_checked: int = 0
    passed_rules_count: int = 0
    failed_rules_count: int = 0
    is_compliant: bool = False


@dataclass(slots=True)
class ReferenceReport(CheckReport):
    total_rules_checked: int = 0
    total_references_checked: int = 0
    references_with_issues: int = 0
    is_compliant: bool = False