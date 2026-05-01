from __future__ import annotations

from ...models.enums import CitationOrdering, Severity
from ...models.reference import Reference
from ...models.reports import RuleResult, Violation
from ...models.rules import CheckContext, ReferenceRule


class ReferenceListOrderRule(ReferenceRule):

    def __init__(self) -> None:
        super().__init__(
            rule_id=self.__class__.__name__,
            description=(
                "Checks that the bibliography list is ordered correctly: "
                "by order of first citation (NUMBERED) or by first author surname (AUTHOR_YEAR)."
            ),
        )

    def check(self, context: CheckContext) -> RuleResult:
        ordering = context.venue_profile.reference_spec.citation_ordering

        if ordering == CitationOrdering.NONE:
            return RuleResult(rule_id=self.rule_id, passed=True, violations=[])

        references = context.paper.references.value or []
        if not references:
            return RuleResult(rule_id=self.rule_id, passed=True, violations=[])

        if ordering == CitationOrdering.NUMBERED:
            return self._check_numbered(context, references)

        if ordering == CitationOrdering.AUTHOR_YEAR:
            return self._check_author_year(references)

        return RuleResult(rule_id=self.rule_id, passed=True, violations=[])

    # ------------------------------------------------------------------ numbered

    def _check_numbered(self, context: CheckContext, references: list[Reference]) -> RuleResult:
        citations = context.paper.citations.value or []

        # Build first-use line per cited key
        first_use: dict[str, int] = {}
        for citation in citations:
            if citation.key is not None and citation.location is not None:
                if citation.key not in first_use:
                    first_use[citation.key] = citation.location
                else:
                    first_use[citation.key] = min(first_use[citation.key], citation.location)

        violations: list[Violation] = []
        prev_line: int = -1

        for ref in references:
            line = first_use.get(ref.citation_key)
            if line is None:
                # Uncited entry — skip (CitationExistenceRule already flagged it)
                continue
            if line <= prev_line:
                violations.append(Violation(
                    rule_id=self.rule_id,
                    severity=Severity.ERROR,
                    message=(
                        f"Bibliography entry '{ref.citation_key}' is out of order: "
                        f"it is first cited at line {line}, which is not after the "
                        f"previous entry's first citation (line {prev_line})."
                    ),
                    suggestion=(
                        "In numbered citation styles, bibliography entries must appear "
                        "in the order they are first cited in the text."
                    ),
                    start_line=line,
                    end_line=line,
                ))
            else:
                prev_line = line

        return RuleResult(
            rule_id=self.rule_id,
            passed=len(violations) == 0,
            violations=violations,
        )

    # ------------------------------------------------------------------ author-year

    def _check_author_year(self, references: list[Reference]) -> RuleResult:
        violations: list[Violation] = []
        skipped_count = 0
        prev_surname: str | None = None

        for ref in references:
            authors = ref.authors.value or []
            if not authors:
                skipped_count += 1
                continue

            surname = authors[0].surname.lower()

            if prev_surname is not None and surname < prev_surname:
                violations.append(Violation(
                    rule_id=self.rule_id,
                    severity=Severity.ERROR,
                    message=(
                        f"Bibliography entry '{ref.citation_key}' is out of alphabetical order: "
                        f"surname '{authors[0].surname}' should come after '{prev_surname.title()}'."
                    ),
                    suggestion=(
                        "In author-year citation styles, bibliography entries must be "
                        "sorted alphabetically by first author surname."
                    ),
                ))
            else:
                prev_surname = surname

        if skipped_count > 0:
            violations.append(Violation(
                rule_id=self.rule_id,
                severity=Severity.WARNING,
                message=(
                    f"{skipped_count} bibliography "
                    f"{'entry' if skipped_count == 1 else 'entries'} could not be "
                    "checked for ordering (no author detected)."
                ),
                suggestion=(
                    "Ensure all bibliography entries have at least one author so "
                    "alphabetical ordering can be verified."
                ),
            ))

        passed = not any(
            v.severity in (Severity.ERROR, Severity.WARNING) for v in violations
        )

        return RuleResult(
            rule_id=self.rule_id,
            passed=passed,
            violations=violations,
        )
