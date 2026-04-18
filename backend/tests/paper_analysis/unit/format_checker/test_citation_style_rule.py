from __future__ import annotations

import pytest

from backend.app.paper_analysis.format_checker.rules.citation_style_rule import (
    CitationStyleRule,
)
from backend.app.paper_analysis.models.enums import Severity
from backend.app.paper_analysis.models.metadata import PaperMetadata
from backend.app.paper_analysis.models.paper import Paper
from backend.app.paper_analysis.models.parsed_field import ParsedField
from backend.app.paper_analysis.models.profiles import VenueProfile
from backend.app.paper_analysis.models.rules import CheckContext
from backend.app.paper_analysis.models.specs import CitationStyle, FormatSpec, ReferenceSpec


def make_venue(*, accepted_styles: list[CitationStyle] | None = None) -> VenueProfile:
    return VenueProfile(
        id="test",
        format_spec=FormatSpec(id="f", style_id="generic"),
        reference_spec=ReferenceSpec(
            id="r",
            accepted_styles=accepted_styles or [],
        ),
    )


def make_paper(*, citation_style: str | None) -> Paper:
    return Paper(
        id="p1",
        source_project_name="test",
        metadata=PaperMetadata(
            citation_style=ParsedField(
                value=citation_style,
                confidence=1.0 if citation_style is not None else 0.0,
            )
        ),
    )


@pytest.fixture
def rule() -> CitationStyleRule:
    return CitationStyleRule()


def test_rule_id_is_class_name(rule: CitationStyleRule) -> None:
    assert rule.rule_id == "CitationStyleRule"


def test_passes_silently_when_venue_has_no_accepted_style_config(
    rule: CitationStyleRule,
) -> None:
    venue = make_venue(accepted_styles=[])
    paper = make_paper(citation_style=None)

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert result.violations == []


def test_warning_when_style_missing_but_venue_requires_one(rule: CitationStyleRule) -> None:
    venue = make_venue(
        accepted_styles=[
            CitationStyle(id="ieee", name="IEEE", bibliography_names=["IEEEtran"])
        ]
    )
    paper = make_paper(citation_style=None)

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert len(result.violations) == 1
    assert result.violations[0].severity == Severity.WARNING
    assert result.violations[0].message == "No bibliography style was detected."


def test_passes_when_detected_style_matches_accepted_name(rule: CitationStyleRule) -> None:
    venue = make_venue(
        accepted_styles=[
            CitationStyle(id="ieee", name="IEEE", bibliography_names=["IEEEtran", "ieeetranS"])
        ]
    )
    paper = make_paper(citation_style="IEEEtran")

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert result.violations == []


def test_passes_case_insensitively(rule: CitationStyleRule) -> None:
    venue = make_venue(
        accepted_styles=[
            CitationStyle(id="acm", name="ACM", bibliography_names=["ACM-Reference-Format"])
        ]
    )
    paper = make_paper(citation_style="acm-reference-format")

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert result.violations == []


def test_accepted_names_from_multiple_styles_are_all_considered(
    rule: CitationStyleRule,
) -> None:
    venue = make_venue(
        accepted_styles=[
            CitationStyle(id="ieee", name="IEEE", bibliography_names=["IEEEtran"]),
            CitationStyle(id="acm", name="ACM", bibliography_names=["ACM-Reference-Format"]),
        ]
    )
    paper = make_paper(citation_style="ACM-Reference-Format")

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert result.violations == []


def test_error_when_detected_style_is_not_accepted(rule: CitationStyleRule) -> None:
    venue = make_venue(
        accepted_styles=[
            CitationStyle(id="ieee", name="IEEE", bibliography_names=["IEEEtran"]),
            CitationStyle(id="acm", name="ACM", bibliography_names=["ACM-Reference-Format"]),
        ]
    )
    paper = make_paper(citation_style="plain")

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert not result.passed
    assert len(result.violations) == 1
    assert result.violations[0].severity == Severity.ERROR
    assert result.violations[0].message == (
        "Detected bibliography style 'plain' is not accepted by the venue."
    )


def test_violations_have_correct_rule_id(rule: CitationStyleRule) -> None:
    venue = make_venue(
        accepted_styles=[
            CitationStyle(id="ieee", name="IEEE", bibliography_names=["IEEEtran"])
        ]
    )
    paper = make_paper(citation_style="plain")

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    for violation in result.violations:
        assert violation.rule_id == rule.rule_id
