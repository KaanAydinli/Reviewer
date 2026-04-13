from __future__ import annotations

from ..models.paper import Paper
from ..models.profiles import VenueProfile
from ..models.reports import FormatReport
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
        raise NotImplementedError
