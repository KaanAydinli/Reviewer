from __future__ import annotations

from ..constants import CLASS_IMPLIED_LAYOUT_DEFAULTS
from ...models.enums import Severity
from ...models.reports import RuleResult, Violation
from ...models.rules import CheckContext, FormatRule


class LayoutRule(FormatRule):
    """
    Validates layout properties against FormatSpec constraints.

    Checks font_size_pt, column_count, and paper_size.
    Class-implied defaults (e.g. IEEEtran -> 10pt) are resolved here
    when the parser found no explicit value in the document options.

    Checks:
      1. Wrong font size   -> ERROR
      2. Wrong column count -> ERROR
      3. Wrong paper size  -> ERROR
    """

    def __init__(self) -> None:
        super().__init__(
            rule_id=self.__class__.__name__,
            description="Validates font size, column count, and paper size against venue requirements",
        )

    def check(self, context: CheckContext) -> RuleResult:
        spec = context.venue_profile.format_spec
        fmt = context.paper.paper_format
        violations: list[Violation] = []

        actual_font_size = self._resolve_font_size_pt(fmt)
        actual_column_count = self._resolve_column_count(fmt)
        actual_paper_size = self._resolve_paper_size(fmt)

        cls_start = fmt.class_options.start_line
        cls_end = fmt.class_options.end_line

        violations.extend(self._check_dimension(
            label="font size",
            actual_value=actual_font_size,
            required_value=spec.required_font_size_pt,
            start_line=cls_start,
            end_line=cls_end,
        ))
        violations.extend(self._check_dimension(
            label="column count",
            actual_value=actual_column_count,
            required_value=spec.required_column_count,
            start_line=cls_start,
            end_line=cls_end,
        ))
        violations.extend(self._check_dimension(
            label="paper size",
            actual_value=actual_paper_size,
            required_value=spec.required_paper_size,
            start_line=cls_start,
            end_line=cls_end,
        ))

        passed = not any(v.severity == Severity.ERROR for v in violations)
        return RuleResult(rule_id=self.rule_id, passed=passed, violations=violations)

    def _check_dimension(
        self,
        *,
        label: str,
        actual_value: int | str | None,
        required_value: int | str | None,
        start_line: int | None = None,
        end_line: int | None = None,
    ) -> list[Violation]:
        if required_value is None:
            return []

        if actual_value is None:
            return [Violation(
                rule_id=self.rule_id,
                severity=Severity.WARNING,
                message=f"Required {label} could not be determined.",
                suggestion=f"Explicitly set the {label} to '{required_value}' in the LaTeX source.",
                start_line=start_line,
                end_line=end_line,
            )]

        if actual_value != required_value:
            return [Violation(
                rule_id=self.rule_id,
                severity=Severity.ERROR,
                message=(
                    f"Detected {label} '{actual_value}' does not match required "
                    f"'{required_value}'."
                ),
                suggestion=f"Change the {label} to '{required_value}'.",
                start_line=start_line,
                end_line=end_line,
            )]

        return []

    def _resolve_font_size_pt(self, fmt) -> int | None:
        if fmt.font_size_pt.value is not None:
            return fmt.font_size_pt.value

        implied = self._class_implied_defaults(fmt)
        return implied.get("font_size_pt")

    def _resolve_column_count(self, fmt) -> int | None:
        if fmt.column_count.value is not None:
            return fmt.column_count.value

        implied = self._class_implied_defaults(fmt)
        return implied.get("column_count")

    def _resolve_paper_size(self, fmt) -> str | None:
        if fmt.paper_size.value is not None:
            return fmt.paper_size.value

        implied = self._class_implied_defaults(fmt)
        paper_size = implied.get("paper_size")
        return paper_size if isinstance(paper_size, str) else None

    def _class_implied_defaults(self, fmt) -> dict[str, int | str]:
        document_class = fmt.document_class.value
        class_options = set(fmt.class_options.value or [])
        implied = dict(CLASS_IMPLIED_LAYOUT_DEFAULTS.get(document_class or "", {}))

        if document_class == "acmart":
            if "sigconf" in class_options:
                implied["column_count"] = 2
            elif "manuscript" in class_options:
                implied["column_count"] = 1

        return implied
