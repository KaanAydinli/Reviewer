from __future__ import annotations

from ..models.enums import Severity
from ..models.paper import Paper
from ..models.profiles import VenueProfile
from ..models.reports import FormatReport, RuleResult, Violation
from ..models.rules import CheckContext
from .rules.citation_style_rule import CitationStyleRule
from .rules.document_class_rule import DocumentClassRule
from .rules.layout_rule import LayoutRule
from .rules.override_rule import OverrideRule
from .rules.package_rule import PackageRule
from .rules.paper_length_rule import PaperLengthRule
from .rules.section_rule import SectionRule


class FormatChecker:
    """
    Orchestrates all format rules and produces a FormatReport.

    Execution order:
      1. DocumentClassRule  — class name and options
      2. PackageRule        — required / forbidden packages
      3. LayoutRule         — font size, column count, paper size
      4. OverrideRule       — forbidden layout override commands
      5. PaperLengthRule    — page and word count limits
      6. SectionRule        — required sections and order
      7. CitationStyleRule  — bibliography style vs accepted styles

    is_compliant = True when no ERROR or WARNING violations exist.
    """

    def run_check(self, paper: Paper, venue_profile: VenueProfile) -> FormatReport:
        context = CheckContext(paper=paper, venue_profile=venue_profile)

        rules = [
            DocumentClassRule(),
            PackageRule(),
            LayoutRule(),
            OverrideRule(),
            PaperLengthRule(),
            SectionRule(),
            CitationStyleRule(),
        ]

        results: list[RuleResult] = [rule.check(context) for rule in rules]
        all_violations: list[Violation] = [v for result in results for v in result.violations]

        is_compliant = not any(
            violation.severity in (Severity.ERROR, Severity.WARNING)
            for violation in all_violations
        )
        passed_count = sum(1 for result in results if result.passed)

        return FormatReport(
            rule_results=results,
            violations=all_violations,
            summary=self._build_summary(results, is_compliant),
            total_rules_checked=len(results),
            passed_rules_count=passed_count,
            failed_rules_count=len(results) - passed_count,
            is_compliant=is_compliant,
        )

    @staticmethod
    def _build_summary(results: list[RuleResult], is_compliant: bool) -> str:
        passed = sum(1 for result in results if result.passed)
        total = len(results)
        status = "compliant" if is_compliant else "non-compliant"
        return f"{passed}/{total} rules passed — {status}."
