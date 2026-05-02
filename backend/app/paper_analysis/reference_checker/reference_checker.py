from __future__ import annotations

from ..models.enums import Severity
from ..models.paper import Paper
from ..models.profiles import VenueProfile
from ..models.reports import ReferenceReport, RuleResult, Violation
from ..models.rules import CheckContext
from ..format_checker.rules.abstract_length_rule import AbstractLengthRule
from .rules.citation_existence_rule import CitationExistenceRule
from .rules.citation_order_rule import CitationOrderRule
from .rules.crossref_validation_rule import CrossRefValidationRule
from .rules.reference_detection_rule import ReferenceDetectionRule
from .rules.reference_list_order_rule import ReferenceListOrderRule


class ReferenceChecker:

    def run_check(self, paper: Paper, venue_profile: VenueProfile) -> ReferenceReport:
        context = CheckContext(paper=paper, venue_profile=venue_profile)

        rules = [
            AbstractLengthRule(),
            ReferenceDetectionRule(),
            CitationExistenceRule(),
            CitationOrderRule(),
            ReferenceListOrderRule(),
        ]
        if venue_profile.reference_spec.verify_via_crossref:
            rules.append(CrossRefValidationRule())

        results: list[RuleResult] = []
        for rule in rules:
            result = rule.check(context)
            results.append(result)
            if isinstance(rule, ReferenceDetectionRule) and not result.passed:
                break  # no references or no style — skip remaining rules

        all_violations: list[Violation] = [v for r in results for v in r.violations]
        error_warning = [
            v for v in all_violations
            if v.severity in (Severity.ERROR, Severity.WARNING)
        ]

        references = paper.references.value or []
        ref_keys = {r.citation_key for r in references}
        references_with_issues = len({
            key for key in ref_keys
            if any(key in v.message for v in error_warning)
        })

        is_compliant = len(error_warning) == 0

        return ReferenceReport(
            rule_results=results,
            violations=all_violations,
            summary=self._build_summary(results, is_compliant),
            total_rules_checked=len(results),
            total_references_checked=len(references),
            references_with_issues=references_with_issues,
            is_compliant=is_compliant,
        )

    # ------------------------------------------------------------------ summary

    @staticmethod
    def _build_summary(results: list[RuleResult], is_compliant: bool) -> str:
        passed = sum(1 for r in results if r.passed)
        total = len(results)
        status = "compliant" if is_compliant else "non-compliant"
        return f"{passed}/{total} rules passed — {status}."
