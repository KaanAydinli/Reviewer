from __future__ import annotations

from ...models.enums import Severity
from ...models.reports import RuleResult, Violation
from ...models.rules import CheckContext, FormatRule


class OverrideRule(FormatRule):
    """
    Validates that the author has not used forbidden layout override commands.

    Compares each has_* flag on PaperFormat against the corresponding
    allow_* field on FormatSpec. If has_X is True and allow_X is False -> ERROR.

    Checks:
      1. has_geometry_override     vs allow_geometry_override     -> ERROR
      2. has_margin_setlength      vs allow_margin_setlength      -> ERROR
      3. has_line_spacing_override vs allow_line_spacing_override -> ERROR
      4. has_negative_vspace       vs allow_negative_vspace       -> ERROR
      5. has_fontsize_override     vs allow_fontsize_override     -> ERROR
    """

    def __init__(self) -> None:
        super().__init__(
            rule_id=self.__class__.__name__,
            description="Validates that forbidden layout override commands are not used",
        )

    def check(self, context: CheckContext) -> RuleResult:
        spec = context.venue_profile.format_spec
        fmt = context.paper.paper_format
        violations: list[Violation] = []

        override_pairs = [
            (
                "has_geometry_override",
                "allow_geometry_override",
                r"\geometry",
                r"Remove the \geometry override from the document.",
            ),
            (
                "has_margin_setlength",
                "allow_margin_setlength",
                r"\setlength on margin lengths",
                r"Remove \setlength overrides that modify margin-related lengths.",
            ),
            (
                "has_line_spacing_override",
                "allow_line_spacing_override",
                "line spacing commands",
                "Remove line spacing override commands from the document.",
            ),
            (
                "has_negative_vspace",
                "allow_negative_vspace",
                r"\vspace with negative value",
                r"Remove negative \vspace commands from the document.",
            ),
            (
                "has_fontsize_override",
                "allow_fontsize_override",
                r"\fontsize or \renewcommand{\normalsize}",
                r"Remove explicit font size override commands from the document.",
            ),
        ]

        for has_attr, allow_attr, label, suggestion in override_pairs:
            override_field = getattr(fmt, has_attr)
            if override_field.value and not getattr(spec, allow_attr):
                violations.append(Violation(
                    rule_id=self.rule_id,
                    severity=Severity.ERROR,
                    message=f"Forbidden layout override detected: {label}.",
                    suggestion=suggestion,
                    start_line=override_field.start_line,
                    end_line=override_field.end_line,
                ))

        passed = not any(v.severity == Severity.ERROR for v in violations)
        return RuleResult(rule_id=self.rule_id, passed=passed, violations=violations)
