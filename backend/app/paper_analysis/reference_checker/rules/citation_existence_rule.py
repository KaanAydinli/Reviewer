from __future__ import annotations

from ...models.enums import Severity
from ...models.reports import RuleResult, Violation
from ...models.rules import CheckContext, ReferenceRule


class CitationExistenceRule(ReferenceRule):

    def __init__(self) -> None:
        super().__init__(
            rule_id=self.__class__.__name__,
            description=(
                "Checks that every \\cite{key} has a matching bibliography entry "
                "and flags bibliography entries that are never cited."
            ),
        )

    def check(self, context: CheckContext) -> RuleResult:
        violations: list[Violation] = []

        citations = context.paper.citations.value or []
        references = context.paper.references.value or []

        ref_keys: set[str] = {r.citation_key for r in references}
        cited_keys: set[str] = {c.key for c in citations}

        if not citations:
            violations.append(Violation(
                rule_id=self.rule_id,
                severity=Severity.WARNING,
                message="No in-text citations detected.",
                suggestion=(
                    r"Use \cite{key} commands in your text to reference "
                    "your bibliography entries."
                ),
            ))
        else:
            first_use: dict[str, int] = {}
            for c in citations:
                if c.key is None or c.key in ref_keys:
                    continue
                if c.key not in first_use:
                    first_use[c.key] = c.location
            for key in sorted(first_use):
                violations.append(Violation(
                    rule_id=self.rule_id,
                    severity=Severity.ERROR,
                    message=f"Citation key '{key}' has no matching bibliography entry.",
                    suggestion=(
                        f"Add an entry with key '{key}' to your .bib file "
                        r"or \bibitem list."
                    ),
                    start_line=first_use[key],
                    end_line=first_use[key],
                ))

        orphaned_keys = ref_keys - cited_keys
        for key in sorted(orphaned_keys):
            violations.append(Violation(
                rule_id=self.rule_id,
                severity=Severity.INFO,
                message=f"Bibliography entry '{key}' is never cited in the text.",
            ))

        passed = not any(
            v.severity in (Severity.ERROR, Severity.WARNING) for v in violations
        )

        return RuleResult(
            rule_id=self.rule_id,
            passed=passed,
            violations=violations,
        )
