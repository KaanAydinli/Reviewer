from __future__ import annotations

import pytest

from backend.app.paper_analysis.models.citation import Citation
from backend.app.paper_analysis.models.enums import Severity
from backend.app.paper_analysis.models.paper import Paper
from backend.app.paper_analysis.models.parsed_field import ParsedField
from backend.app.paper_analysis.models.profiles import VenueProfile
from backend.app.paper_analysis.models.reference import Reference
from backend.app.paper_analysis.models.rules import CheckContext
from backend.app.paper_analysis.models.specs import FormatSpec, ReferenceSpec
from backend.app.paper_analysis.reference_checker.rules.citation_existence_rule import (
    CitationExistenceRule,
)


# ------------------------------------------------------------------ helpers

def make_venue() -> VenueProfile:
    return VenueProfile(
        id="test",
        format_spec=FormatSpec(id="f", style_id="generic"),
        reference_spec=ReferenceSpec(id="r"),
    )


def make_paper(
    citation_keys: list[str],
    reference_keys: list[str],
) -> Paper:
    paper = Paper(id="p1", source_project_name="test")
    paper.citations = ParsedField(
        value=[Citation(key=k) for k in citation_keys],
        confidence=1.0,
    )
    paper.references = ParsedField(
        value=[Reference(citation_key=k) for k in reference_keys],
        confidence=1.0,
    )
    return paper


@pytest.fixture
def rule() -> CitationExistenceRule:
    return CitationExistenceRule()


@pytest.fixture
def venue() -> VenueProfile:
    return make_venue()


# ------------------------------------------------------------------ tests

def test_rule_id_is_class_name(rule: CitationExistenceRule) -> None:
    assert rule.rule_id == "CitationExistenceRule"


def test_passes_when_all_citations_match_references(rule, venue) -> None:
    paper = make_paper(["smith2020", "jones2021"], ["smith2020", "jones2021"])
    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert result.violations == []


def test_error_for_each_missing_citation_key(rule, venue) -> None:
    paper = make_paper(["smith2020", "missing1", "missing2"], ["smith2020"])
    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert not result.passed
    errors = [v for v in result.violations if v.severity == Severity.ERROR]
    assert len(errors) == 2
    assert {v.message for v in errors} == {
        "Citation key 'missing1' has no matching bibliography entry.",
        "Citation key 'missing2' has no matching bibliography entry.",
    }


def test_duplicate_citations_produce_single_violation(rule, venue) -> None:
    # \cite{ghost} appears three times — only one ERROR expected
    paper = make_paper(["ghost", "ghost", "ghost"], ["smith2020"])
    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    errors = [v for v in result.violations if v.severity == Severity.ERROR]
    assert len(errors) == 1
    assert errors[0].message == "Citation key 'ghost' has no matching bibliography entry."


def test_info_for_orphaned_bibliography_entry(rule, venue) -> None:
    paper = make_paper(["smith2020"], ["smith2020", "orphan2021"])
    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed  # INFO only → passed
    infos = [v for v in result.violations if v.severity == Severity.INFO]
    assert len(infos) == 1
    assert infos[0].message == "Bibliography entry 'orphan2021' is never cited in the text."


def test_warning_when_no_in_text_citations(rule, venue) -> None:
    paper = make_paper([], ["smith2020", "jones2021"])
    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert not result.passed
    warnings = [v for v in result.violations if v.severity == Severity.WARNING]
    assert len(warnings) == 1
    assert "in-text citations" in warnings[0].message.lower()


def test_no_citations_still_reports_all_orphans(rule, venue) -> None:
    paper = make_paper([], ["ref1", "ref2", "ref3"])
    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    infos = [v for v in result.violations if v.severity == Severity.INFO]
    assert len(infos) == 3


def test_violations_have_correct_rule_id(rule, venue) -> None:
    paper = make_paper(["ghost"], ["orphan"])
    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    for violation in result.violations:
        assert violation.rule_id == rule.rule_id


def test_violation_order_is_deterministic(rule, venue) -> None:
    # Missing keys and orphans should both be sorted alphabetically
    paper = make_paper(["z_missing", "a_missing"], ["z_orphan", "a_orphan"])
    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    errors = [v for v in result.violations if v.severity == Severity.ERROR]
    infos = [v for v in result.violations if v.severity == Severity.INFO]

    assert errors[0].message < errors[1].message
    assert infos[0].message < infos[1].message
