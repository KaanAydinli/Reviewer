from __future__ import annotations

from ...models.enums import Severity, WordCountTarget
from ...models.reports import RuleResult, Violation
from ...models.rules import CheckContext, FormatRule


class PaperLengthRule(FormatRule):
    """
    Validates paper length against FormatSpec page and word count limits.

    Checks:
      1. page_count below min_pages        -> ERROR
      2. page_count exceeds max_pages      -> ERROR
      3. effective word_count below min    -> ERROR
      4. effective word_count exceeds max  -> ERROR
      5. abstract word_count below min     -> ERROR
      6. abstract word_count exceeds max   -> ERROR
         (effective word_count target controlled by FormatSpec.word_count_target
          and include_* flags)
    """

    def __init__(self) -> None:
        super().__init__(
            rule_id=self.__class__.__name__,
            description="Validates page count and word count against venue limits",
        )

    def check(self, context: CheckContext) -> RuleResult:
        spec = context.venue_profile.format_spec
        paper = context.paper
        violations: list[Violation] = []

        violations.extend(self._check_limit(
            label="page count",
            actual_value=paper.page_count.value,
            min_value=spec.min_pages,
            max_value=spec.max_pages,
        ))
        effective_word_count = self._calculate_effective_word_count(context)
        violations.extend(self._check_limit(
            label="word count",
            actual_value=effective_word_count,
            min_value=spec.min_words,
            max_value=spec.max_words,
        ))
        violations.extend(self._check_limit(
            label="abstract word count",
            actual_value=paper.abstract_word_count.value,
            min_value=spec.min_abstract_words,
            max_value=spec.max_abstract_words,
        ))

        passed = not any(v.severity == Severity.ERROR for v in violations)
        return RuleResult(rule_id=self.rule_id, passed=passed, violations=violations)

    def _check_limit(
        self,
        *,
        label: str,
        actual_value: int | None,
        min_value: int | None,
        max_value: int | None,
    ) -> list[Violation]:
        effective_min = min_value if min_value is not None and min_value > 0 else None

        if effective_min is None and max_value is None:
            return []

        if actual_value is None:
            expected_parts: list[str] = []
            if effective_min is not None:
                expected_parts.append(f"minimum {effective_min}")
            if max_value is not None:
                expected_parts.append(f"maximum {max_value}")
            return [Violation(
                rule_id=self.rule_id,
                severity=Severity.WARNING,
                message=f"Required {label} could not be determined.",
                suggestion=(
                    f"Provide a verifiable {label} to check the "
                    f"{' and '.join(expected_parts)}."
                ),
            )]

        if effective_min is not None and actual_value < effective_min:
            return [Violation(
                rule_id=self.rule_id,
                severity=Severity.ERROR,
                message=f"Detected {label} '{actual_value}' is below minimum '{effective_min}'.",
                suggestion=f"Increase the {label} to at least '{effective_min}'.",
            )]

        if max_value is not None and actual_value > max_value:
            return [Violation(
                rule_id=self.rule_id,
                severity=Severity.ERROR,
                message=f"Detected {label} '{actual_value}' exceeds maximum '{max_value}'.",
                suggestion=f"Reduce the {label} to at most '{max_value}'.",
            )]

        return []

    def _calculate_effective_word_count(self, context: CheckContext) -> int | None:
        paper = context.paper
        spec = context.venue_profile.format_spec

        components = [
            paper.front_matter_word_count.value,
            paper.body_word_count.value,
        ]

        if spec.word_count_target != WordCountTarget.BODY:
            components.append(paper.abstract_word_count.value)

        if spec.include_references_in_word_count:
            components.append(paper.references_word_count.value)

        if spec.include_appendices_in_word_count:
            components.append(paper.appendix_word_count.value)

        if spec.include_footnotes_in_word_count:
            components.append(paper.metadata.front_matter_footnote_word_count.value)
            components.append(paper.metadata.body_footnote_word_count.value)

            if spec.word_count_target != WordCountTarget.BODY:
                components.append(paper.metadata.abstract_footnote_word_count.value)

            if spec.include_references_in_word_count:
                components.append(paper.metadata.references_footnote_word_count.value)

            if spec.include_appendices_in_word_count:
                components.append(paper.metadata.appendix_footnote_word_count.value)

        if any(value is None for value in components):
            return None

        return sum(value for value in components if value is not None)
