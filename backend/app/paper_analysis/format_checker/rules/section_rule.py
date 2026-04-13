from __future__ import annotations

from ...models.reports import RuleResult
from ...models.rules import CheckContext, FormatRule


class SectionRule(FormatRule):
    """
    Validates paper sections against FormatSpec section requirements.

    Checks:
      1. Missing required section              -> ERROR
      2. Section order violation               -> WARNING
      3. Duplicate section of the same type   -> WARNING
    """

    def __init__(self) -> None:
        super().__init__(
            rule_id=self.__class__.__name__,
            description="Validates required sections and their order against venue requirements",
        )

    def check(self, context: CheckContext) -> RuleResult:
        raise NotImplementedError
