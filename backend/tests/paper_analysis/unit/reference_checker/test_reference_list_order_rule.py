from __future__ import annotations

import pytest

from backend.app.paper_analysis.models.authors import ReferenceAuthor
from backend.app.paper_analysis.models.citation import Citation
from backend.app.paper_analysis.models.enums import CitationOrdering, Severity
from backend.app.paper_analysis.models.paper import Paper
from backend.app.paper_analysis.models.parsed_field import ParsedField
from backend.app.paper_analysis.models.profiles import VenueProfile
from backend.app.paper_analysis.models.reference import Reference
from backend.app.paper_analysis.models.rules import CheckContext
from backend.app.paper_analysis.models.specs import FormatSpec, ReferenceSpec
from backend.app.paper_analysis.reference_checker.rules.reference_list_order_rule import (
    ReferenceListOrderRule,
)


# ------------------------------------------------------------------ helpers

def make_venue(ordering: CitationOrdering) -> VenueProfile:
    return VenueProfile(
        id="test",
        format_spec=FormatSpec(id="f", style_id="generic"),
        reference_spec=ReferenceSpec(id="r", citation_ordering=ordering),
    )


def make_ref(key: str, surname: str | None = None) -> Reference:
    ref = Reference(citation_key=key)
    if surname is not None:
        ref.authors = ParsedField(
            value=[ReferenceAuthor(surname=surname)],
            confidence=1.0,
        )
    return ref


def make_paper(
    references: list[Reference],
    citations: list[tuple[str, int]] | None = None,
) -> Paper:
    paper = Paper(id="p1", source_project_name="test")
    paper.references = ParsedField(value=references, confidence=1.0)
    if citations is not None:
        paper.citations = ParsedField(
            value=[Citation(key=k, location=loc) for k, loc in citations],
            confidence=1.0,
        )
    return paper


@pytest.fixture
def rule() -> ReferenceListOrderRule:
    return ReferenceListOrderRule()


# ------------------------------------------------------------------ shared

def test_rule_id_is_class_name(rule: ReferenceListOrderRule) -> None:
    assert rule.rule_id == "ReferenceListOrderRule"


def test_skipped_for_none_ordering(rule) -> None:
    venue = make_venue(CitationOrdering.NONE)
    paper = make_paper([make_ref("b"), make_ref("a")])
    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert result.violations == []


# ------------------------------------------------------------------ numbered

def test_numbered_passes_when_bib_matches_citation_order(rule) -> None:
    venue = make_venue(CitationOrdering.NUMBERED)
    refs = [make_ref("smith2020"), make_ref("jones2021"), make_ref("brown2019")]
    # smith cited first (line 1), jones second (line 5), brown third (line 10)
    paper = make_paper(refs, [("smith2020", 1), ("jones2021", 5), ("brown2019", 10)])
    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert result.violations == []


def test_numbered_error_when_bib_order_does_not_match_citation_order(rule) -> None:
    venue = make_venue(CitationOrdering.NUMBERED)
    # bibliography lists jones before smith, but smith is cited first in text
    refs = [make_ref("jones2021"), make_ref("smith2020")]
    paper = make_paper(refs, [("smith2020", 1), ("jones2021", 5)])
    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert not result.passed
    errors = [v for v in result.violations if v.severity == Severity.ERROR]
    assert len(errors) == 1
    # jones2021 is first in bib (cited at line 5) → prev_line=5.
    # smith2020 is second in bib (cited at line 1) → 1 <= 5 → smith2020 flagged.
    assert "smith2020" in errors[0].message


def test_numbered_skips_uncited_entries(rule) -> None:
    venue = make_venue(CitationOrdering.NUMBERED)
    # orphan2022 is never cited — should not cause a violation
    refs = [make_ref("smith2020"), make_ref("orphan2022"), make_ref("jones2021")]
    paper = make_paper(refs, [("smith2020", 1), ("jones2021", 5)])
    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed


def test_numbered_first_use_taken_from_earliest_occurrence(rule) -> None:
    venue = make_venue(CitationOrdering.NUMBERED)
    refs = [make_ref("smith2020"), make_ref("jones2021")]
    # smith cited at lines 10 and 2 — first use is line 2
    paper = make_paper(refs, [("smith2020", 10), ("jones2021", 5), ("smith2020", 2)])
    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed


# ------------------------------------------------------------------ author-year

def test_author_year_passes_when_sorted_alphabetically(rule) -> None:
    venue = make_venue(CitationOrdering.AUTHOR_YEAR)
    refs = [make_ref("r1", "Adams"), make_ref("r2", "Brown"), make_ref("r3", "Clarke")]
    paper = make_paper(refs)
    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert result.violations == []


def test_author_year_error_when_out_of_alphabetical_order(rule) -> None:
    venue = make_venue(CitationOrdering.AUTHOR_YEAR)
    refs = [make_ref("r1", "Brown"), make_ref("r2", "Adams"), make_ref("r3", "Clarke")]
    paper = make_paper(refs)
    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert not result.passed
    errors = [v for v in result.violations if v.severity == Severity.ERROR]
    assert len(errors) == 1
    assert "Adams" in errors[0].message


def test_author_year_comparison_is_case_insensitive(rule) -> None:
    venue = make_venue(CitationOrdering.AUTHOR_YEAR)
    refs = [make_ref("r1", "adams"), make_ref("r2", "Brown"), make_ref("r3", "clarke")]
    paper = make_paper(refs)
    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed


def test_author_year_warning_when_entry_has_no_authors(rule) -> None:
    venue = make_venue(CitationOrdering.AUTHOR_YEAR)
    refs = [make_ref("r1", "Adams"), make_ref("r2"), make_ref("r3", "Clarke")]
    paper = make_paper(refs)
    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert not result.passed
    warnings = [v for v in result.violations if v.severity == Severity.WARNING]
    assert len(warnings) == 1
    assert "1" in warnings[0].message  # skipped_count = 1


def test_author_year_warning_counts_all_skipped_entries(rule) -> None:
    venue = make_venue(CitationOrdering.AUTHOR_YEAR)
    refs = [make_ref("r1"), make_ref("r2"), make_ref("r3", "Adams")]
    paper = make_paper(refs)
    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    warnings = [v for v in result.violations if v.severity == Severity.WARNING]
    assert len(warnings) == 1
    assert "2" in warnings[0].message  # skipped_count = 2


def test_violation_rule_ids_match(rule) -> None:
    venue = make_venue(CitationOrdering.AUTHOR_YEAR)
    refs = [make_ref("r1", "Brown"), make_ref("r2", "Adams")]
    paper = make_paper(refs)
    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    for violation in result.violations:
        assert violation.rule_id == rule.rule_id
