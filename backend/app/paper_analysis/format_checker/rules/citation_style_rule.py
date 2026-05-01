from __future__ import annotations

from ...models.enums import Severity
from ...models.reports import RuleResult, Violation
from ...models.rules import CheckContext, FormatRule


class CitationStyleRule(FormatRule):
    """
    Validates the detected citation/bibliography style against the venue's accepted styles.

    Reads paper.metadata.citation_style and checks it against
    ReferenceSpec.accepted_styles (list of CitationStyle with bibliography_names).

    Checks:
      1. No citation style detected                        -> WARNING
      2. Detected style not in venue's accepted_styles     -> ERROR
    """

    def __init__(self) -> None:
        super().__init__(
            rule_id=self.__class__.__name__,
            description="Validates bibliography style against venue accepted styles",
        )

    def check(self, context: CheckContext) -> RuleResult:
        accepted_styles = context.venue_profile.reference_spec.accepted_styles or []
        if not accepted_styles:
            return RuleResult(rule_id=self.rule_id, passed=True, violations=[])

        citation_field = context.paper.citation_style
        detected_style = (citation_field.value or "").strip()
        cs_start = citation_field.start_line
        cs_end = citation_field.end_line

        if not detected_style:
            return RuleResult(
                rule_id=self.rule_id,
                passed=True,
                violations=[
                    Violation(
                        rule_id=self.rule_id,
                        severity=Severity.WARNING,
                        message="No bibliography style was detected.",
                        suggestion=(
                            r"Use \bibliographystyle{...} or equivalent style package "
                            "configuration so the venue style can be verified."
                        ),
                    )
                ],
            )

        accepted_names = sorted({
            bibliography_name.strip()
            for style in accepted_styles
            for bibliography_name in style.bibliography_names
            if bibliography_name.strip()
        })
        accepted_lookup = {name.lower() for name in accepted_names}

        if detected_style.lower() in accepted_lookup:
            return RuleResult(rule_id=self.rule_id, passed=True, violations=[])

        accepted_display = ", ".join(accepted_names)
        return RuleResult(
            rule_id=self.rule_id,
            passed=False,
            violations=[
                Violation(
                    rule_id=self.rule_id,
                    severity=Severity.ERROR,
                    message=(
                        f"Detected bibliography style '{detected_style}' is not accepted "
                        "by the venue."
                    ),
                    suggestion=(
                        "Use one of the accepted bibliography styles: "
                        f"{accepted_display}."
                    ),
                    start_line=cs_start,
                    end_line=cs_end,
                )
            ],
        )
