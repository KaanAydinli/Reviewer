from __future__ import annotations

from ...models.enums import Severity
from ...models.reports import RuleResult, Violation
from ...models.rules import CheckContext, FormatRule
from ...parser.latex_compiler import LatexCompiler


class CompilationRule(FormatRule):
    """
    Verifies that the paper compiles successfully with tectonic.

    Must run first — if compilation fails, subsequent rules may be checking
    incomplete or corrupted parse data.

    Skips gracefully when:
    - context.project is None (no project available, e.g. in unit tests)
    - tectonic is not installed
    - pypdf is not installed

    Severity contract:
    - Compilation failure         → ERROR (blocks is_compliant)
    - tectonic / pypdf missing    → WARNING (cannot verify, not a hard failure)
    - No project provided         → silent pass (unit-test context, nothing to compile)
    """

    def __init__(self) -> None:
        super().__init__(
            rule_id=self.__class__.__name__,
            description="Verifies that the paper compiles successfully with tectonic",
        )

    def check(self, context: CheckContext) -> RuleResult:
        if context.project is None:
            return RuleResult(rule_id=self.rule_id, passed=True, violations=[])

        _, issues = LatexCompiler().get_page_count(context.project)

        # LatexCompiler returns issues only when something went wrong
        # (tectonic missing, compilation failed, pypdf missing)
        compilation_failed = any(
            "Failed to compile" in issue.message for issue in issues
        )

        if compilation_failed:
            return RuleResult(
                rule_id=self.rule_id,
                passed=False,
                violations=[
                    Violation(
                        rule_id=self.rule_id,
                        message=self._extract_errors(issues[0].message),
                        severity=Severity.ERROR,
                    )
                ],
            )

        # tectonic/pypdf not installed → WARNING, but don't fail the rule
        if issues:
            return RuleResult(
                rule_id=self.rule_id,
                passed=True,
                violations=[
                    Violation(
                        rule_id=self.rule_id,
                        message=issues[0].message,
                        severity=Severity.WARNING,
                    )
                ],
            )

        return RuleResult(rule_id=self.rule_id, passed=True, violations=[])

    @staticmethod
    def _extract_errors(message: str) -> str:
        """
        Strips tectonic font warnings from the compiler output, keeping only
        lines that contain 'error:' or 'LaTeX Error'. Produces a clean,
        actionable message for the LLM retry context.
        """
        error_lines = [
            line for line in message.splitlines()
            if "error:" in line.lower() or "latex error" in line.lower()
        ]
        if error_lines:
            return "Compilation errors:\n" + "\n".join(error_lines)
        return message  # fallback: return full message if no error lines found
