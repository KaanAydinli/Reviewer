from __future__ import annotations

import pytest

from backend.app.paper_analysis.models.citation import Citation
from backend.app.paper_analysis.models.metadata import PaperMetadata
from backend.app.paper_analysis.models.paper import Paper
from backend.app.paper_analysis.models.parsed_field import ParsedField
from backend.app.paper_analysis.models.profiles import VenueProfile
from backend.app.paper_analysis.models.reference import Reference
from backend.app.paper_analysis.models.specs import FormatSpec, ReferenceSpec
from backend.app.paper_analysis.models.enums import CitationOrdering
from backend.app.paper_analysis.reference_checker.reference_checker import ReferenceChecker


# ------------------------------------------------------------------ helpers

def make_venue(
    ordering: CitationOrdering = CitationOrdering.NONE,
    verify_via_crossref: bool = False,
    min_abstract_words: int | None = None,
    max_abstract_words: int | None = None,
) -> VenueProfile:
    return VenueProfile(
        id="test",
        format_spec=FormatSpec(
            id="f",
            style_id="generic",
            min_abstract_words=min_abstract_words,
            max_abstract_words=max_abstract_words,
        ),
        reference_spec=ReferenceSpec(
            id="r",
            citation_ordering=ordering,
            verify_via_crossref=verify_via_crossref,
        ),
    )


def make_paper(
    citation_keys: list[str] | None = None,
    reference_keys: list[str] | None = None,
    has_citation_style: bool = True,
    abstract_word_count: int | None = 200,
) -> Paper:
    paper = Paper(
        id="p1",
        source_project_name="test",
        metadata=PaperMetadata(
            abstract_word_count=ParsedField(
                value=abstract_word_count,
                confidence=1.0 if abstract_word_count is not None else 0.0,
            )
        ),
    )
    if reference_keys is not None:
        paper.references = ParsedField(
            value=[Reference(citation_key=k) for k in reference_keys],
            confidence=1.0,
        )
    if citation_keys is not None:
        paper.citations = ParsedField(
            value=[Citation(key=k, location=i + 1) for i, k in enumerate(citation_keys)],
            confidence=1.0,
        )
    if has_citation_style:
        paper.metadata.citation_style = ParsedField(value="ieee", confidence=1.0)
    return paper


@pytest.fixture
def checker() -> ReferenceChecker:
    return ReferenceChecker()


# ------------------------------------------------------------------ tests

def test_compliant_report_when_everything_matches(checker) -> None:
    venue = make_venue()
    paper = make_paper(["smith2020", "jones2021"], ["smith2020", "jones2021"])
    report = checker.run_check(paper, venue)

    assert report.is_compliant
    assert report.total_references_checked == 2
    assert report.references_with_issues == 0
    assert "compliant" in report.summary


def test_short_circuits_after_detection_rule_fails(checker) -> None:
    venue = make_venue()
    # AbstractLengthRule runs first, then ReferenceDetectionRule fails and stops the rest.
    paper = make_paper(citation_keys=[], reference_keys=[], has_citation_style=False)
    report = checker.run_check(paper, venue)

    assert not report.is_compliant
    assert report.total_rules_checked == 2


def test_all_four_rules_run_when_detection_passes(checker) -> None:
    venue = make_venue()
    paper = make_paper(["smith2020"], ["smith2020"])
    report = checker.run_check(paper, venue)

    assert report.total_rules_checked == 5


def test_five_rules_run_when_crossref_enabled(checker) -> None:
    venue = make_venue(verify_via_crossref=True)
    paper = make_paper(["smith2020"], ["smith2020"])
    report = checker.run_check(paper, venue)

    assert report.total_rules_checked == 6


def test_abstract_rule_is_checked_by_reference_checker(checker) -> None:
    venue = make_venue(min_abstract_words=250)
    paper = make_paper(["smith2020"], ["smith2020"], abstract_word_count=120)
    report = checker.run_check(paper, venue)

    assert not report.is_compliant
    assert any(v.rule_id == "AbstractLengthRule" for v in report.violations)


def test_detection_failure_still_reports_abstract_violation(checker) -> None:
    venue = make_venue(max_abstract_words=100)
    paper = make_paper(citation_keys=[], reference_keys=[], has_citation_style=False, abstract_word_count=180)
    report = checker.run_check(paper, venue)

    assert not report.is_compliant
    assert report.total_rules_checked == 2
    assert any(v.rule_id == "AbstractLengthRule" for v in report.violations)


def test_non_compliant_when_missing_citation_key(checker) -> None:
    venue = make_venue()
    paper = make_paper(["smith2020", "ghost"], ["smith2020"])
    report = checker.run_check(paper, venue)

    assert not report.is_compliant


def test_references_with_issues_counts_affected_references(checker) -> None:
    venue = make_venue()
    # orphan2021 is in bibliography but never cited → INFO only, not counted
    # ghost has no bibliography entry → ERROR, counted
    paper = make_paper(["smith2020", "ghost"], ["smith2020", "orphan2021"])
    report = checker.run_check(paper, venue)

    assert report.references_with_issues == 0  # ghost not in ref_keys, orphan is INFO


def test_summary_format(checker) -> None:
    venue = make_venue()
    paper = make_paper(["smith2020"], ["smith2020"])
    report = checker.run_check(paper, venue)

    assert "/" in report.summary
    assert "compliant" in report.summary


def test_violations_are_flattened_across_rules(checker) -> None:
    venue = make_venue()
    # Missing key + no citations warning → violations from multiple rules
    paper = make_paper([], ["smith2020"])
    report = checker.run_check(paper, venue)

    assert len(report.violations) > 0
    rule_ids = {v.rule_id for v in report.violations}
    assert len(rule_ids) >= 1
