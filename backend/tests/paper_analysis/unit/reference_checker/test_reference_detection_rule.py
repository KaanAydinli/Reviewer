from __future__ import annotations

import pytest

from backend.app.paper_analysis.models.enums import CitationOrdering, Severity
from backend.app.paper_analysis.models.paper import Paper
from backend.app.paper_analysis.models.parsed_field import ParsedField
from backend.app.paper_analysis.models.profiles import VenueProfile
from backend.app.paper_analysis.models.reference import Reference
from backend.app.paper_analysis.models.rules import CheckContext
from backend.app.paper_analysis.models.specs import FormatSpec, ReferenceSpec
from backend.app.paper_analysis.reference_checker.rules.reference_detection_rule import (
    ReferenceDetectionRule,
)


# ------------------------------------------------------------------ helpers

def make_venue() -> VenueProfile:
    return VenueProfile(
        id="test",
        format_spec=FormatSpec(id="f", style_id="generic"),
        reference_spec=ReferenceSpec(id="r"),
    )


def make_paper(*, has_references: bool, has_citation_style: bool) -> Paper:
    paper = Paper(id="p1", source_project_name="test")
    if has_references:
        paper.references = ParsedField(
            value=[Reference(citation_key="smith2020")],
            confidence=1.0,
        )
    if has_citation_style:
        paper.metadata.citation_style = ParsedField(value="ieee", confidence=1.0)
    return paper


@pytest.fixture
def rule() -> ReferenceDetectionRule:
    return ReferenceDetectionRule()


@pytest.fixture
def venue() -> VenueProfile:
    return make_venue()


# ------------------------------------------------------------------ tests

def test_rule_id_is_class_name(rule: ReferenceDetectionRule) -> None:
    assert rule.rule_id == "ReferenceDetectionRule"


def test_passes_when_references_and_style_present(rule, venue) -> None:
    paper = make_paper(has_references=True, has_citation_style=True)
    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert result.violations == []


def test_fails_with_two_warnings_when_nothing_detected(rule, venue) -> None:
    paper = make_paper(has_references=False, has_citation_style=False)
    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert not result.passed
    assert len(result.violations) == 2
    assert all(v.severity == Severity.WARNING for v in result.violations)


def test_warns_on_missing_citation_style_only(rule, venue) -> None:
    paper = make_paper(has_references=True, has_citation_style=False)
    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert not result.passed
    assert len(result.violations) == 1
    assert result.violations[0].severity == Severity.WARNING
    assert "citation style" in result.violations[0].message.lower()


def test_warns_on_missing_bibliography_only(rule, venue) -> None:
    paper = make_paper(has_references=False, has_citation_style=True)
    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert not result.passed
    assert len(result.violations) == 1
    assert result.violations[0].severity == Severity.WARNING
    assert "bibliography" in result.violations[0].message.lower()


def test_violation_rule_ids_match_rule(rule, venue) -> None:
    paper = make_paper(has_references=False, has_citation_style=False)
    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    for violation in result.violations:
        assert violation.rule_id == rule.rule_id
