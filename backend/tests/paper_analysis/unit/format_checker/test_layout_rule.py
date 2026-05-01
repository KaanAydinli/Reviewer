from __future__ import annotations

import pytest

from backend.app.paper_analysis.format_checker.rules.layout_rule import LayoutRule
from backend.app.paper_analysis.models.enums import Severity
from backend.app.paper_analysis.models.paper import Paper
from backend.app.paper_analysis.models.paper_format import PaperFormat
from backend.app.paper_analysis.models.parsed_field import ParsedField
from backend.app.paper_analysis.models.profiles import VenueProfile
from backend.app.paper_analysis.models.rules import CheckContext
from backend.app.paper_analysis.models.specs import FormatSpec, ReferenceSpec


def make_venue(
    *,
    required_font_size_pt: int | None = None,
    required_column_count: int | None = None,
    required_paper_size: str | None = None,
) -> VenueProfile:
    return VenueProfile(
        id="test",
        format_spec=FormatSpec(
            id="f",
            style_id="generic",
            required_font_size_pt=required_font_size_pt,
            required_column_count=required_column_count,
            required_paper_size=required_paper_size,
        ),
        reference_spec=ReferenceSpec(id="r"),
    )


def make_paper(
    *,
    document_class: str | None = None,
    class_options: list[str] | None = None,
    font_size_pt: int | None = None,
    column_count: int | None = None,
    paper_size: str | None = None,
) -> Paper:
    paper = Paper(id="p1", source_project_name="test")
    paper.paper_format = PaperFormat(
        document_class=ParsedField(value=document_class, confidence=1.0),
        class_options=ParsedField(value=class_options or [], confidence=1.0),
        font_size_pt=ParsedField(value=font_size_pt, confidence=1.0 if font_size_pt is not None else 0.0),
        column_count=ParsedField(value=column_count, confidence=1.0 if column_count is not None else 0.0),
        paper_size=ParsedField(value=paper_size, confidence=1.0 if paper_size is not None else 0.0),
    )
    return paper


@pytest.fixture
def rule() -> LayoutRule:
    return LayoutRule()


def test_rule_id_is_class_name(rule: LayoutRule) -> None:
    assert rule.rule_id == "LayoutRule"


def test_passes_when_explicit_layout_matches(rule: LayoutRule) -> None:
    venue = make_venue(
        required_font_size_pt=11,
        required_column_count=1,
        required_paper_size="letterpaper",
    )
    paper = make_paper(font_size_pt=11, column_count=1, paper_size="letterpaper")

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert result.violations == []


def test_explicit_mismatch_is_error(rule: LayoutRule) -> None:
    venue = make_venue(required_font_size_pt=10)
    paper = make_paper(font_size_pt=11)

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert not result.passed
    assert len(result.violations) == 1
    assert result.violations[0].severity == Severity.ERROR
    assert result.violations[0].message == (
        "Detected font size '11' does not match required '10'."
    )


def test_ieeetran_implied_defaults_are_used(rule: LayoutRule) -> None:
    venue = make_venue(
        required_font_size_pt=10,
        required_column_count=2,
        required_paper_size="letterpaper",
    )
    paper = make_paper(document_class="IEEEtran")

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert result.violations == []


def test_acmart_sigconf_implies_two_columns_and_letterpaper(rule: LayoutRule) -> None:
    venue = make_venue(required_column_count=2, required_paper_size="letterpaper")
    paper = make_paper(document_class="acmart", class_options=["sigconf"])

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert result.violations == []


def test_acmart_manuscript_implies_one_column(rule: LayoutRule) -> None:
    venue = make_venue(required_column_count=1)
    paper = make_paper(document_class="acmart", class_options=["manuscript"])

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert result.violations == []


def test_unresolvable_required_values_emit_warnings(rule: LayoutRule) -> None:
    venue = make_venue(
        required_font_size_pt=11,
        required_column_count=1,
        required_paper_size="letterpaper",
    )
    paper = make_paper(document_class="article")

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    warnings = [v for v in result.violations if v.severity == Severity.WARNING]
    assert len(warnings) == 3
    assert {v.message for v in warnings} == {
        "Required font size could not be determined.",
        "Required column count could not be determined.",
        "Required paper size could not be determined.",
    }


def test_explicit_value_overrides_implied_default(rule: LayoutRule) -> None:
    venue = make_venue(required_paper_size="a4paper")
    paper = make_paper(document_class="IEEEtran", paper_size="a4paper")

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert result.violations == []


def test_known_implied_mismatch_is_error(rule: LayoutRule) -> None:
    venue = make_venue(required_paper_size="a4paper")
    paper = make_paper(document_class="aaai24")

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert not result.passed
    errors = [v for v in result.violations if v.severity == Severity.ERROR]
    assert len(errors) == 1
    assert errors[0].message == (
        "Detected paper size 'letterpaper' does not match required 'a4paper'."
    )


def test_llncs_implied_defaults_are_used(rule: LayoutRule) -> None:
    venue = make_venue(
        required_font_size_pt=10,
        required_column_count=1,
        required_paper_size="a4paper",
    )
    paper = make_paper(document_class="llncs")

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert result.violations == []


def test_aaai24_implied_defaults_are_used(rule: LayoutRule) -> None:
    venue = make_venue(
        required_font_size_pt=10,
        required_column_count=2,
        required_paper_size="letterpaper",
    )
    paper = make_paper(document_class="aaai24")

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert result.violations == []


def test_acmart_without_format_option_has_no_implied_column_count(rule: LayoutRule) -> None:
    # acmart without sigconf or manuscript → column_count is unresolvable → WARNING
    venue = make_venue(required_column_count=2)
    paper = make_paper(document_class="acmart", class_options=[])

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    warnings = [v for v in result.violations if v.severity == Severity.WARNING]
    assert len(warnings) == 1
    assert "column count" in warnings[0].message


def test_violations_have_correct_rule_id(rule: LayoutRule) -> None:
    venue = make_venue(required_column_count=2)
    paper = make_paper(document_class="acmart")

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    for violation in result.violations:
        assert violation.rule_id == rule.rule_id
