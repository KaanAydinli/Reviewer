from __future__ import annotations

from ...models.enums import Severity
from ...models.latex_object import LatexCommand
from ...models.reports import RuleResult, Violation
from ...models.rules import CheckContext, FormatRule
from ...parser.utils import all_nodes


class DocumentClassRule(FormatRule):
    """
    Validates the document class and its options against FormatSpec constraints.

    Checks:
      1. Wrong class name           -> ERROR  (stops option checks)
      2. Missing required option    -> ERROR
      3. Forbidden option present   -> ERROR
      4. Unknown option             -> WARNING
    """

    def __init__(self) -> None:
        super().__init__(
            rule_id=self.__class__.__name__,
            description="Validates document class name and options against venue requirements",
        )

    def check(self, context: CheckContext) -> RuleResult:
        spec = context.venue_profile.format_spec
        fmt = context.paper.paper_format
        violations: list[Violation] = []

        if not spec.required_document_class:
            return RuleResult(rule_id=self.rule_id, passed=True, violations=[])

        actual_class = fmt.document_class.value

        dc_start = fmt.document_class.start_line
        dc_end = fmt.document_class.end_line

        if actual_class != spec.required_document_class:
            actual_display = actual_class if actual_class is not None else "None"
            violations.append(Violation(
                rule_id=self.rule_id,
                severity=Severity.ERROR,
                message=(
                    f"Document class '{actual_display}' does not match required "
                    f"'{spec.required_document_class}'."
                ),
                suggestion=(
                    f"Change to \\documentclass{{{spec.required_document_class}}}."
                ),
                start_line=dc_start,
                end_line=dc_end,
            ))
            return RuleResult(rule_id=self.rule_id, passed=False, violations=violations)

        actual_options = set(fmt.class_options.value or [])

        for option in spec.required_class_options:
            if option not in actual_options:
                violations.append(Violation(
                    rule_id=self.rule_id,
                    severity=Severity.ERROR,
                    message=f"Required document class option '{option}' is missing.",
                    suggestion=(
                        f"Add '{option}' to the \\documentclass options for "
                        f"'{spec.required_document_class}'."
                    ),
                    start_line=dc_start,
                    end_line=dc_end,
                ))

        forbidden_options = set(spec.forbidden_class_options)
        for option in spec.forbidden_class_options:
            if option in actual_options:
                violations.append(Violation(
                    rule_id=self.rule_id,
                    severity=Severity.ERROR,
                    message=f"Forbidden document class option '{option}' is present.",
                    suggestion=(
                        f"Remove '{option}' from the \\documentclass options for "
                        f"'{spec.required_document_class}'."
                    ),
                    start_line=dc_start,
                    end_line=dc_end,
                ))

        known_options = set(spec.required_class_options) | set(spec.allowed_class_options)
        for option in sorted(actual_options):
            if option not in known_options and option not in forbidden_options:
                violations.append(Violation(
                    rule_id=self.rule_id,
                    severity=Severity.WARNING,
                    message=(
                        f"Document class option '{option}' is not explicitly allowed "
                        "by the venue."
                    ),
                    suggestion=(
                        f"Remove '{option}' or add it to the venue's allowed "
                        "document class options."
                    ),
                    start_line=dc_start,
                    end_line=dc_end,
                ))

        passed = not any(v.severity == Severity.ERROR for v in violations)
        return RuleResult(rule_id=self.rule_id, passed=passed, violations=violations)
