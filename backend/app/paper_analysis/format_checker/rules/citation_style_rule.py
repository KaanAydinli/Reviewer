from __future__ import annotations

from ...models.reports import RuleResult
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
        raise NotImplementedError
