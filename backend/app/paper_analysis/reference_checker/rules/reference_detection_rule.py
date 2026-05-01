from __future__ import annotations

from ...models.enums import Severity
from ...models.reports import RuleResult, Violation
from ...models.rules import CheckContext, ReferenceRule


class ReferenceDetectionRule(ReferenceRule):

    def __init__(self) -> None:
        super().__init__(
            rule_id=self.__class__.__name__,
            description="Checks that the paper has a detectable bibliography and citation style.",
        )

    def check(self, context: CheckContext) -> RuleResult:
        violations: list[Violation] = []

        if not context.paper.metadata.has_citation_style:
            violations.append(Violation(
                rule_id=self.rule_id,
                severity=Severity.WARNING,
                message="No citation style detected in the LaTeX source.",
                suggestion=(
                    "Add \\bibliographystyle{...} or \\usepackage[style=...]{biblatex} "
                    "so the venue's expected style can be verified."
                ),
            ))

        if not context.paper.has_references:
            violations.append(Violation(
                rule_id=self.rule_id,
                severity=Severity.WARNING,
                message="No bibliography detected in the LaTeX source.",
                suggestion=(
                    "Add a .bib file with \\bibliography{refs} or use "
                    "\\bibitem entries inside a thebibliography environment."
                ),
            ))

        return RuleResult(
            rule_id=self.rule_id,
            passed=len(violations) == 0,
            violations=violations,
        )
