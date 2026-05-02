from __future__ import annotations

from ...models.enums import Severity
from ...models.reports import RuleResult, Violation
from ...models.rules import CheckContext, FormatRule


class AbstractLengthRule(FormatRule):
    """Validates abstract word count against venue-defined min/max limits."""

    def __init__(self) -> None:
        super().__init__(
            rule_id=self.__class__.__name__,
            description="Validates abstract word count against venue limits",
        )

    def check(self, context: CheckContext) -> RuleResult:
        spec = context.venue_profile.format_spec
        min_w = spec.min_abstract_words
        max_w = spec.max_abstract_words

        if not min_w and not max_w:
            return RuleResult(rule_id=self.rule_id, passed=True, violations=[])

        actual = context.paper.abstract_word_count.value
        violations: list[Violation] = []

        if actual is None:
            parts: list[str] = []
            if min_w:
                parts.append(f"minimum {min_w}")
            if max_w:
                parts.append(f"maximum {max_w}")
            violations.append(Violation(
                rule_id=self.rule_id,
                severity=Severity.WARNING,
                message="Abstract word count could not be determined.",
                suggestion=f"Ensure the abstract word count meets the {' and '.join(parts)} requirement.",
            ))
        else:
            if min_w and actual < min_w:
                violations.append(Violation(
                    rule_id=self.rule_id,
                    severity=Severity.ERROR,
                    message=f"Abstract word count '{actual}' is below the minimum '{min_w}'.",
                    suggestion=f"Expand the abstract to at least {min_w} words.",
                ))
            if max_w and actual > max_w:
                violations.append(Violation(
                    rule_id=self.rule_id,
                    severity=Severity.ERROR,
                    message=f"Abstract word count '{actual}' exceeds the maximum '{max_w}'.",
                    suggestion=f"Shorten the abstract to at most {max_w} words.",
                ))

        passed = not any(v.severity == Severity.ERROR for v in violations)
        return RuleResult(rule_id=self.rule_id, passed=passed, violations=violations)
