from __future__ import annotations

from ...models.reports import RuleResult
from ...models.rules import CheckContext, FormatRule


class PackageRule(FormatRule):
    """
    Validates packages against FormatSpec constraints.

    Checks:
      1. Missing required package   -> WARNING
      2. Forbidden package present  -> ERROR
    """

    def __init__(self) -> None:
        super().__init__(
            rule_id=self.__class__.__name__,
            description="Validates required and forbidden packages against venue requirements",
        )

    def check(self, context: CheckContext) -> RuleResult:
        raise NotImplementedError
