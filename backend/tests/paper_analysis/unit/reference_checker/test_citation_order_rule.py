from __future__ import annotations

import pytest

from backend.app.paper_analysis.models.citation import Citation
from backend.app.paper_analysis.models.enums import CitationOrdering, Severity
from backend.app.paper_analysis.models.paper import Paper
from backend.app.paper_analysis.models.parsed_field import ParsedField
from backend.app.paper_analysis.models.profiles import VenueProfile
from backend.app.paper_analysis.models.reference import Reference
from backend.app.paper_analysis.models.rules import CheckContext
from backend.app.paper_analysis.models.specs import FormatSpec, ReferenceSpec
from backend.app.paper_analysis.reference_checker.rules.citation_order_rule import (
    CitationOrderRule,
)


# ------------------------------------------------------------------ helpers

def make_venue(ordering: CitationOrdering) -> VenueProfile:
    return VenueProfile(
        id="test",
        format_spec=FormatSpec(id="f", style_id="generic"),
        reference_spec=ReferenceSpec(id="r", citation_ordering=ordering),
    )


def make_paper(
    citations: list[tuple[str, int]],   # (key, line_number)
    reference_keys: list[str],          # bibliography order
) -> Paper:
    paper = Paper(id="p1", source_project_name="test")
    paper.citations = ParsedField(
        value=[Citation(key=k, location=loc) for k, loc in citations],
        confidence=1.0,
    )
    paper.references = ParsedField(
        value=[Reference(citation_key=k) for k in reference_keys],
        confidence=1.0,
    )
    return paper


@pytest.fixture
def rule() -> CitationOrderRule:
    return CitationOrderRule()


# ------------------------------------------------------------------ tests

def test_rule_id_is_class_name(rule: CitationOrderRule) -> None:
    assert rule.rule_id == "CitationOrderRule"


def test_skipped_for_author_year_ordering(rule) -> None:
    venue = make_venue(CitationOrdering.AUTHOR_YEAR)
    paper = make_paper([("jones2021", 5), ("smith2020", 1)], ["smith2020", "jones2021"])
    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert result.violations == []


def test_skipped_for_none_ordering(rule) -> None:
    venue = make_venue(CitationOrdering.NONE)
    paper = make_paper([("jones2021", 5), ("smith2020", 1)], ["smith2020", "jones2021"])
    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert result.violations == []


def test_passes_when_citations_in_correct_order(rule) -> None:
    venue = make_venue(CitationOrdering.NUMBERED)
    # bib: [smith2020=1, jones2021=2, brown2019=3]
    # first use: smith@line1, jones@line5, brown@line10 → correct
    paper = make_paper(
        [("smith2020", 1), ("jones2021", 5), ("brown2019", 10)],
        ["smith2020", "jones2021", "brown2019"],
    )
    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert result.violations == []


def test_error_when_citation_used_before_earlier_numbered_entry(rule) -> None:
    venue = make_venue(CitationOrdering.NUMBERED)
    # bib: [smith2020=1, jones2021=2]
    # first use: jones@line1, smith@line5 → jones is [2] but used before [1]
    paper = make_paper(
        [("jones2021", 1), ("smith2020", 5)],
        ["smith2020", "jones2021"],
    )
    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert not result.passed
    assert len(result.violations) == 1
    assert result.violations[0].severity == Severity.ERROR
    # jones2021 (bib index 2) is used first → expected advances to 1.
    # smith2020 (bib index 1) is used second but its bib position is lower → flagged.
    assert "smith2020" in result.violations[0].message


def test_first_use_taken_from_earliest_occurrence(rule) -> None:
    venue = make_venue(CitationOrdering.NUMBERED)
    # smith2020 cited at lines 10 and 2 — first use should be line 2
    # jones2021 cited at line 5 — must come after smith's first use (line 2) → fine
    paper = make_paper(
        [("smith2020", 10), ("jones2021", 5), ("smith2020", 2)],
        ["smith2020", "jones2021"],
    )
    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed


def test_keys_not_in_bibliography_are_skipped(rule) -> None:
    venue = make_venue(CitationOrdering.NUMBERED)
    # "ghost" has no bibliography entry — should be ignored, not crash
    paper = make_paper(
        [("smith2020", 1), ("ghost", 3), ("jones2021", 5)],
        ["smith2020", "jones2021"],
    )
    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed


def test_citations_without_location_are_skipped(rule) -> None:
    venue = make_venue(CitationOrdering.NUMBERED)
    paper = make_paper([], ["smith2020"])
    # manually add a citation with no location
    paper.citations.value.append(Citation(key="smith2020", location=None))
    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed


def test_passes_when_no_citations(rule) -> None:
    venue = make_venue(CitationOrdering.NUMBERED)
    paper = make_paper([], ["smith2020"])
    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed


def test_violation_rule_id_matches(rule) -> None:
    venue = make_venue(CitationOrdering.NUMBERED)
    paper = make_paper(
        [("jones2021", 1), ("smith2020", 5)],
        ["smith2020", "jones2021"],
    )
    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    for violation in result.violations:
        assert violation.rule_id == rule.rule_id
