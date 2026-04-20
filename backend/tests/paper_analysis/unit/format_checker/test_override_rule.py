from __future__ import annotations

import pytest

from backend.app.paper_analysis.format_checker.rules.override_rule import OverrideRule
from backend.app.paper_analysis.models.enums import Severity
from backend.app.paper_analysis.models.paper import Paper
from backend.app.paper_analysis.models.paper_format import PaperFormat
from backend.app.paper_analysis.models.parsed_field import ParsedField
from backend.app.paper_analysis.models.profiles import VenueProfile
from backend.app.paper_analysis.models.rules import CheckContext
from backend.app.paper_analysis.models.specs import FormatSpec, ReferenceSpec


def _flag(value: bool) -> ParsedField[bool]:
    return ParsedField(value=value, confidence=1.0 if value else 0.0)


def make_venue(
    *,
    allow_geometry_override: bool = True,
    allow_margin_setlength: bool = True,
    allow_line_spacing_override: bool = True,
    allow_negative_vspace: bool = True,
    allow_fontsize_override: bool = True,
) -> VenueProfile:
    return VenueProfile(
        id="test",
        format_spec=FormatSpec(
            id="f",
            style_id="generic",
            allow_geometry_override=allow_geometry_override,
            allow_margin_setlength=allow_margin_setlength,
            allow_line_spacing_override=allow_line_spacing_override,
            allow_negative_vspace=allow_negative_vspace,
            allow_fontsize_override=allow_fontsize_override,
        ),
        reference_spec=ReferenceSpec(id="r"),
    )


def make_paper(
    *,
    has_geometry_override: bool = False,
    has_margin_setlength: bool = False,
    has_line_spacing_override: bool = False,
    has_negative_vspace: bool = False,
    has_fontsize_override: bool = False,
) -> Paper:
    paper = Paper(id="p1", source_project_name="test")
    paper.paper_format = PaperFormat(
        has_geometry_override=_flag(has_geometry_override),
        has_margin_setlength=_flag(has_margin_setlength),
        has_line_spacing_override=_flag(has_line_spacing_override),
        has_negative_vspace=_flag(has_negative_vspace),
        has_fontsize_override=_flag(has_fontsize_override),
    )
    return paper


@pytest.fixture
def rule() -> OverrideRule:
    return OverrideRule()


def test_rule_id_is_class_name(rule: OverrideRule) -> None:
    assert rule.rule_id == "OverrideRule"


def test_passes_when_no_overrides_are_used(rule: OverrideRule) -> None:
    venue = make_venue(
        allow_geometry_override=False,
        allow_margin_setlength=False,
        allow_line_spacing_override=False,
        allow_negative_vspace=False,
        allow_fontsize_override=False,
    )
    paper = make_paper()

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert result.violations == []


def test_passes_when_overrides_are_used_but_allowed(rule: OverrideRule) -> None:
    venue = make_venue()
    paper = make_paper(
        has_geometry_override=True,
        has_margin_setlength=True,
        has_line_spacing_override=True,
        has_negative_vspace=True,
        has_fontsize_override=True,
    )

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert result.violations == []


def test_emits_one_error_per_forbidden_override(rule: OverrideRule) -> None:
    venue = make_venue(
        allow_geometry_override=False,
        allow_margin_setlength=False,
        allow_line_spacing_override=False,
        allow_negative_vspace=False,
        allow_fontsize_override=False,
    )
    paper = make_paper(
        has_geometry_override=True,
        has_margin_setlength=True,
        has_line_spacing_override=True,
        has_negative_vspace=True,
        has_fontsize_override=True,
    )

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert not result.passed
    errors = [v for v in result.violations if v.severity == Severity.ERROR]
    assert len(errors) == 5
    assert {v.message for v in errors} == {
        r"Forbidden layout override detected: \geometry.",
        r"Forbidden layout override detected: \setlength on margin lengths.",
        "Forbidden layout override detected: line spacing commands.",
        r"Forbidden layout override detected: \vspace with negative value.",
        r"Forbidden layout override detected: \fontsize or \renewcommand{\normalsize}.",
    }


def test_mixed_allow_and_disallow_behavior(rule: OverrideRule) -> None:
    venue = make_venue(
        allow_geometry_override=True,
        allow_margin_setlength=False,
        allow_line_spacing_override=True,
        allow_negative_vspace=False,
        allow_fontsize_override=True,
    )
    paper = make_paper(
        has_geometry_override=True,
        has_margin_setlength=True,
        has_line_spacing_override=True,
        has_negative_vspace=True,
        has_fontsize_override=True,
    )

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert not result.passed
    errors = [v for v in result.violations if v.severity == Severity.ERROR]
    assert len(errors) == 2
    assert {v.message for v in errors} == {
        r"Forbidden layout override detected: \setlength on margin lengths.",
        r"Forbidden layout override detected: \vspace with negative value.",
    }


def test_violations_have_correct_rule_id(rule: OverrideRule) -> None:
    venue = make_venue(allow_geometry_override=False)
    paper = make_paper(has_geometry_override=True)

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    for violation in result.violations:
        assert violation.rule_id == rule.rule_id


def test_violation_order_is_deterministic(rule: OverrideRule) -> None:
    venue = make_venue(
        allow_geometry_override=False,
        allow_margin_setlength=False,
        allow_line_spacing_override=False,
        allow_negative_vspace=False,
        allow_fontsize_override=False,
    )
    paper = make_paper(
        has_geometry_override=True,
        has_margin_setlength=True,
        has_line_spacing_override=True,
        has_negative_vspace=True,
        has_fontsize_override=True,
    )

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert [v.message for v in result.violations] == [
        r"Forbidden layout override detected: \geometry.",
        r"Forbidden layout override detected: \setlength on margin lengths.",
        "Forbidden layout override detected: line spacing commands.",
        r"Forbidden layout override detected: \vspace with negative value.",
        r"Forbidden layout override detected: \fontsize or \renewcommand{\normalsize}.",
    ]
