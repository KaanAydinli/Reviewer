from __future__ import annotations

from ...models.reports import RuleResult
from ...models.rules import CheckContext, FormatRule


class LayoutRule(FormatRule):
    """
    Validates layout properties against FormatSpec constraints.

    Checks font_size_pt, column_count, and paper_size.
    Class-implied defaults (e.g. IEEEtran -> 10pt) are resolved here
    when the parser found no explicit value in the document options.

    Checks:
      1. Wrong font size   -> ERROR
      2. Wrong column count -> ERROR
      3. Wrong paper size  -> ERROR
    """

    def __init__(self) -> None:
        super().__init__(
            rule_id=self.__class__.__name__,
            description="Validates font size, column count, and paper size against venue requirements",
        )

    def check(self, context: CheckContext) -> RuleResult:
        raise NotImplementedError
