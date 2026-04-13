from __future__ import annotations

from ...models.reports import RuleResult
from ...models.rules import CheckContext, FormatRule


class DocumentClassRule(FormatRule):
    """
    Validates the document class and its options against FormatSpec constraints.

    Checks:
      1. Wrong class name           -> ERROR  (stops option checks)
      2. Missing required option    -> ERROR
      3. Forbidden option present   -> ERROR
      4. Unknown option             -> WARNING
    """

    def __init__(self) -> None:
        super().__init__(
            rule_id=self.__class__.__name__,
            description="Validates document class name and options against venue requirements",
        )

    def check(self, context: CheckContext) -> RuleResult:
        raise NotImplementedError
