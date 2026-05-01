from __future__ import annotations

from ...models.enums import CitationOrdering, Severity
from ...models.reports import RuleResult, Violation
from ...models.rules import CheckContext, ReferenceRule


class CitationOrderRule(ReferenceRule):

    def __init__(self) -> None:
        super().__init__(
            rule_id=self.__class__.__name__,
            description=(
                "Checks that in-text citations appear in order of first use "
                "(applies to NUMBERED citation styles only)."
            ),
        )

    def check(self, context: CheckContext) -> RuleResult:
        if context.venue_profile.reference_spec.citation_ordering != CitationOrdering.NUMBERED:
            return RuleResult(rule_id=self.rule_id, passed=True, violations=[])

        citations = context.paper.citations.value or []
        references = context.paper.references.value or []

        if not citations or not references:
            return RuleResult(rule_id=self.rule_id, passed=True, violations=[])

        # Expected order: position of each key in the bibliography list (0-based index)
        ref_index: dict[str, int] = {
            r.citation_key: i for i, r in enumerate(references)
        }

        # Actual order: first-use line number for each key that exists in bibliography
        first_use: dict[str, int] = {}
        for citation in citations:
            if citation.key in ref_index and citation.location is not None:
                if citation.key not in first_use:
                    first_use[citation.key] = citation.location
                else:
                    first_use[citation.key] = min(first_use[citation.key], citation.location)

        # Sort keys by first-use line number to get the actual citation order
        keys_by_first_use = sorted(first_use, key=lambda k: first_use[k])

        violations: list[Violation] = []
        expected_index = -1

        for key in keys_by_first_use:
            current_index = ref_index[key]
            if current_index <= expected_index:
                violations.append(Violation(
                    rule_id=self.rule_id,
                    severity=Severity.ERROR,
                    message=(
                        f"Citation '{key}' (bibliography position {current_index + 1}) "
                        f"appears out of order in the text (first used at line {first_use[key]})."
                    ),
                    suggestion=(
                        "Numbered citations must appear in order of first use. "
                        "Reorder your in-text citations or renumber your bibliography."
                    ),
                    start_line=first_use[key],
                    end_line=first_use[key],
                ))
            else:
                expected_index = current_index

        return RuleResult(
            rule_id=self.rule_id,
            passed=len(violations) == 0,
            violations=violations,
        )
