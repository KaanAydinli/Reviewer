from __future__ import annotations

from ...models.enums import Severity
from ...models.reports import RuleResult, Violation
from ...models.rules import CheckContext, FormatRule


class PackageRule(FormatRule):
    """
    Validates packages against FormatSpec constraints.

    Checks:
      1. Missing required package   -> WARNING
      2. Forbidden package present  -> ERROR
    """

    def __init__(self) -> None:
        super().__init__(
            rule_id=self.__class__.__name__,
            description="Validates required and forbidden packages against venue requirements",
        )

    def check(self, context: CheckContext) -> RuleResult:
        spec = context.venue_profile.format_spec
        fmt = context.paper.paper_format
        violations: list[Violation] = []

        actual_packages = set(fmt.packages.value or [])

        missing_required = sorted(
            package
            for package in spec.required_packages
            if package not in actual_packages
        )
        for package in missing_required:
            violations.append(Violation(
                rule_id=self.rule_id,
                severity=Severity.WARNING,
                message=f"Required package '{package}' is missing.",
                suggestion=f"Add \\usepackage{{{package}}} to the document preamble.",
            ))

        pkg_start = fmt.packages.start_line
        pkg_end = fmt.packages.end_line

        present_forbidden = sorted(
            package
            for package in spec.forbidden_packages
            if package in actual_packages
        )
        for package in present_forbidden:
            violations.append(Violation(
                rule_id=self.rule_id,
                severity=Severity.ERROR,
                message=f"Forbidden package '{package}' is present.",
                suggestion=(
                    f"Remove \\usepackage{{{package}}} from the document preamble."
                ),
                start_line=pkg_start,
                end_line=pkg_end,
            ))

        passed = not any(v.severity == Severity.ERROR for v in violations)
        return RuleResult(rule_id=self.rule_id, passed=passed, violations=violations)
