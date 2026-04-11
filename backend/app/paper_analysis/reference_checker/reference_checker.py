from __future__ import annotations

from ..models.paper import Paper
from ..models.profiles import VenueProfile
from ..models.reports import ReferenceReport, RuleResult
from ..models.rules import CheckContext
from .rules.citation_existence_rule import CitationExistenceRule
from .rules.citation_order_rule import CitationOrderRule
from .rules.reference_list_order_rule import ReferenceListOrderRule
from .rules.crossref_validation_rule import CrossRefValidationRule
from .rules.reference_detection_rule import ReferenceDetectionRule


class ReferenceChecker:

    def run_check(self, paper: Paper, venue_profile: VenueProfile) -> ReferenceReport:
        context = CheckContext(paper=paper, venue_profile=venue_profile)

        rules = [ReferenceDetectionRule(), CitationExistenceRule(), CitationOrderRule(), ReferenceListOrderRule()]
        if venue_profile.reference_spec.verify_via_crossref:
            rules.append(CrossRefValidationRule())

        results: list[RuleResult] = []
        for rule in rules:
            result = rule.check(context)
            results.append(result)
            if not result.passed and rule.rule_id == ReferenceDetectionRule.RULE_ID:
                break  # no references — skip remaining rules

        ...
