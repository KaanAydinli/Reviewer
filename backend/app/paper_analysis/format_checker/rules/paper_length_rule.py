from __future__ import annotations

from ...models.reports import RuleResult
from ...models.rules import CheckContext, FormatRule


class PaperLengthRule(FormatRule):
    """
    Validates paper length against FormatSpec page and word count limits.

    Checks:
      1. page_count exceeds max_pages   -> ERROR
      2. word_count exceeds max_words   -> ERROR
         (word_count target controlled by FormatSpec.word_count_target
          and include_* flags)
    """

    def __init__(self) -> None:
        super().__init__(
            rule_id=self.__class__.__name__,
            description="Validates page count and word count against venue limits",
        )

    def check(self, context: CheckContext) -> RuleResult:
        raise NotImplementedError
