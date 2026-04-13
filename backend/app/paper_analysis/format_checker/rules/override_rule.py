from __future__ import annotations

from ...models.reports import RuleResult
from ...models.rules import CheckContext, FormatRule


class OverrideRule(FormatRule):
    """
    Validates that the author has not used forbidden layout override commands.

    Compares each has_* flag on PaperFormat against the corresponding
    allow_* field on FormatSpec. If has_X is True and allow_X is False -> ERROR.

    Checks:
      1. has_geometry_override     vs allow_geometry_override     -> ERROR
      2. has_margin_setlength      vs allow_margin_setlength      -> ERROR
      3. has_line_spacing_override vs allow_line_spacing_override -> ERROR
      4. has_negative_vspace       vs allow_negative_vspace       -> ERROR
      5. has_fontsize_override     vs allow_fontsize_override     -> ERROR
    """

    def __init__(self) -> None:
        super().__init__(
            rule_id=self.__class__.__name__,
            description="Validates that forbidden layout override commands are not used",
        )

    def check(self, context: CheckContext) -> RuleResult:
        raise NotImplementedError
