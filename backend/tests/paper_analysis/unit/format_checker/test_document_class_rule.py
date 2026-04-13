from __future__ import annotations

import pytest

from backend.app.paper_analysis.format_checker.rules.document_class_rule import (
    DocumentClassRule,
)
from backend.app.paper_analysis.models.enums import Severity
from backend.app.paper_analysis.models.paper import Paper
from backend.app.paper_analysis.models.paper_format import PaperFormat
from backend.app.paper_analysis.models.parsed_field import ParsedField
from backend.app.paper_analysis.models.profiles import VenueProfile
from backend.app.paper_analysis.models.rules import CheckContext
from backend.app.paper_analysis.models.specs import FormatSpec, ReferenceSpec


def make_venue(
    *,
    required_document_class: str | None = "IEEEtran",
    required_class_options: list[str] | None = None,
    forbidden_class_options: list[str] | None = None,
    allowed_class_options: list[str] | None = None,
) -> VenueProfile:
    return VenueProfile(
        id="test",
        format_spec=FormatSpec(
            id="f",
            style_id="generic",
            required_document_class=required_document_class,
            required_class_options=required_class_options or [],
            forbidden_class_options=forbidden_class_options or [],
            allowed_class_options=allowed_class_options or [],
        ),
        reference_spec=ReferenceSpec(id="r"),
    )


def make_paper(
    *,
    document_class: str | None,
    class_options: list[str] | None = None,
) -> Paper:
    paper = Paper(id="p1", source_project_name="test")
    paper.paper_format = PaperFormat(
        document_class=ParsedField(value=document_class, confidence=1.0),
        class_options=ParsedField(value=class_options or [], confidence=1.0),
    )
    return paper


@pytest.fixture
def rule() -> DocumentClassRule:
    return DocumentClassRule()


def test_rule_id_is_class_name(rule: DocumentClassRule) -> None:
    assert rule.rule_id == "DocumentClassRule"


def test_passes_when_required_class_and_options_match(rule: DocumentClassRule) -> None:
    venue = make_venue(
        required_document_class="IEEEtran",
        required_class_options=["conference", "a4paper"],
    )
    paper = make_paper(document_class="IEEEtran", class_options=["conference", "a4paper"])

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert result.violations == []


def test_skips_when_no_required_document_class_is_configured(rule: DocumentClassRule) -> None:
    venue = make_venue(required_document_class=None)
    paper = make_paper(document_class="article", class_options=["11pt"])

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert result.violations == []


def test_wrong_document_class_returns_single_error_and_skips_option_checks(
    rule: DocumentClassRule,
) -> None:
    venue = make_venue(
        required_document_class="IEEEtran",
        required_class_options=["conference"],
        forbidden_class_options=["draft"],
        allowed_class_options=["a4paper"],
    )
    paper = make_paper(document_class="article", class_options=["draft"])

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert not result.passed
    assert len(result.violations) == 1
    assert result.violations[0].severity == Severity.ERROR
    assert result.violations[0].message == (
        "Document class 'article' does not match required 'IEEEtran'."
    )


def test_missing_required_options_are_errors(rule: DocumentClassRule) -> None:
    venue = make_venue(
        required_document_class="IEEEtran",
        required_class_options=["conference", "a4paper"],
    )
    paper = make_paper(document_class="IEEEtran", class_options=["conference"])

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert not result.passed
    errors = [v for v in result.violations if v.severity == Severity.ERROR]
    assert len(errors) == 1
    assert errors[0].message == "Required document class option 'a4paper' is missing."


def test_forbidden_options_are_errors(rule: DocumentClassRule) -> None:
    venue = make_venue(
        required_document_class="IEEEtran",
        forbidden_class_options=["draft", "peerreview"],
    )
    paper = make_paper(document_class="IEEEtran", class_options=["draft", "peerreview"])

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert not result.passed
    errors = [v for v in result.violations if v.severity == Severity.ERROR]
    assert len(errors) == 2
    assert {v.message for v in errors} == {
        "Forbidden document class option 'draft' is present.",
        "Forbidden document class option 'peerreview' is present.",
    }


def test_unknown_options_warn_when_allowed_list_is_configured(
    rule: DocumentClassRule,
) -> None:
    venue = make_venue(
        required_document_class="IEEEtran",
        required_class_options=["conference"],
        allowed_class_options=["a4paper"],
    )
    paper = make_paper(
        document_class="IEEEtran",
        class_options=["conference", "draftcls", "a4paper"],
    )

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    warnings = [v for v in result.violations if v.severity == Severity.WARNING]
    assert len(warnings) == 1
    assert warnings[0].message == (
        "Document class option 'draftcls' is not explicitly allowed by the venue."
    )


def test_unknown_options_warn_even_when_allowed_list_is_empty(
    rule: DocumentClassRule,
) -> None:
    venue = make_venue(
        required_document_class="IEEEtran",
        required_class_options=["conference"],
        allowed_class_options=[],
    )
    paper = make_paper(document_class="IEEEtran", class_options=["conference", "draftcls"])

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    warnings = [v for v in result.violations if v.severity == Severity.WARNING]
    assert len(warnings) == 1
    assert warnings[0].message == (
        "Document class option 'draftcls' is not explicitly allowed by the venue."
    )


def test_none_document_class_with_required_class_is_error(rule: DocumentClassRule) -> None:
    # Parser found no \documentclass at all — value is None
    venue = make_venue(required_document_class="IEEEtran")
    paper = make_paper(document_class=None, class_options=[])

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert not result.passed
    assert len(result.violations) == 1
    assert result.violations[0].severity == Severity.ERROR
    assert "None" in result.violations[0].message


def test_violations_have_correct_rule_id(rule: DocumentClassRule) -> None:
    venue = make_venue(
        required_document_class="IEEEtran",
        required_class_options=["conference"],
        forbidden_class_options=["draft"],
    )
    paper = make_paper(document_class="IEEEtran", class_options=["draft"])

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    for violation in result.violations:
        assert violation.rule_id == rule.rule_id
