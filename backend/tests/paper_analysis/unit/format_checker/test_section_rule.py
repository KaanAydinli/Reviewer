from __future__ import annotations

import pytest

from backend.app.paper_analysis.format_checker.rules.section_rule import SectionRule
from backend.app.paper_analysis.models.enums import Severity, SectionType
from backend.app.paper_analysis.models.paper import Paper
from backend.app.paper_analysis.models.parsed_field import ParsedField
from backend.app.paper_analysis.models.profiles import VenueProfile
from backend.app.paper_analysis.models.rules import CheckContext
from backend.app.paper_analysis.models.section import Section
from backend.app.paper_analysis.models.specs import FormatSpec, ReferenceSpec


def make_venue(
    *,
    required_sections: list[str] | None = None,
    section_order: list[str] | None = None,
) -> VenueProfile:
    return VenueProfile(
        id="test",
        format_spec=FormatSpec(
            id="f",
            style_id="generic",
            required_sections=required_sections or [],
            section_order=section_order or [],
        ),
        reference_spec=ReferenceSpec(id="r"),
    )


def make_section(title: str, *, order: int = 0, section_type: SectionType = SectionType.OTHER) -> Section:
    return Section(
        id=f"s-{order}-{title}",
        title=ParsedField(value=title, confidence=1.0),
        type=section_type,
        order=order,
    )


def make_paper(titles: list[str]) -> Paper:
    return Paper(
        id="p1",
        source_project_name="test",
        sections=ParsedField(
            value=[make_section(title, order=index) for index, title in enumerate(titles)],
            confidence=1.0,
        ),
    )


@pytest.fixture
def rule() -> SectionRule:
    return SectionRule()


def test_rule_id_is_class_name(rule: SectionRule) -> None:
    assert rule.rule_id == "SectionRule"


def test_passes_when_required_sections_exist_and_order_is_valid(rule: SectionRule) -> None:
    venue = make_venue(
        required_sections=["abstract", "introduction", "conclusion"],
        section_order=["abstract", "introduction", "conclusion"],
    )
    paper = make_paper(["Abstract", "Introduction", "Conclusion"])

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert result.violations == []


def test_missing_required_sections_are_errors(rule: SectionRule) -> None:
    venue = make_venue(required_sections=["abstract", "introduction", "conclusion"])
    paper = make_paper(["Abstract", "Conclusion"])

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert not result.passed
    errors = [v for v in result.violations if v.severity == Severity.ERROR]
    assert len(errors) == 1
    assert errors[0].message == "Required section 'introduction' is missing."


def test_section_order_violation_is_warning(rule: SectionRule) -> None:
    venue = make_venue(section_order=["abstract", "introduction", "conclusion"])
    paper = make_paper(["Introduction", "Abstract", "Conclusion"])

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    warnings = [v for v in result.violations if v.severity == Severity.WARNING]
    assert len(warnings) == 1
    assert warnings[0].message == (
        "Section order violation: 'abstract' should appear before 'introduction'."
    )


def test_duplicate_section_titles_are_warnings(rule: SectionRule) -> None:
    venue = make_venue()
    paper = make_paper(["Introduction", "Methods", "Introduction"])

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    warnings = [v for v in result.violations if v.severity == Severity.WARNING]
    assert len(warnings) == 1
    assert warnings[0].message == "Duplicate section title 'introduction' detected."


def test_duplicate_other_sections_with_different_titles_are_not_flagged(
    rule: SectionRule,
) -> None:
    venue = make_venue()
    paper = Paper(
        id="p1",
        source_project_name="test",
        sections=ParsedField(
            value=[
                make_section("Background", order=0, section_type=SectionType.OTHER),
                make_section("Discussion", order=1, section_type=SectionType.OTHER),
            ],
            confidence=1.0,
        ),
    )

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert result.violations == []


def test_missing_section_and_order_warning_can_coexist(rule: SectionRule) -> None:
    venue = make_venue(
        required_sections=["abstract", "introduction", "conclusion"],
        section_order=["abstract", "introduction", "conclusion"],
    )
    paper = make_paper(["Conclusion", "Abstract"])

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert not result.passed
    assert [v.message for v in result.violations] == [
        "Required section 'introduction' is missing.",
        "Section order violation: 'abstract' should appear before 'conclusion'.",
    ]


def test_empty_section_list_with_required_sections_emits_errors(rule: SectionRule) -> None:
    venue = make_venue(required_sections=["abstract", "introduction"])
    paper = make_paper([])

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert not result.passed
    errors = [v for v in result.violations if v.severity == Severity.ERROR]
    assert len(errors) == 2
    assert {v.message for v in errors} == {
        "Required section 'abstract' is missing.",
        "Required section 'introduction' is missing.",
    }


def test_section_order_skips_sections_not_in_paper(rule: SectionRule) -> None:
    # Venue orders abstract → methods → conclusion, but paper has no "methods".
    # The rule should skip the missing section and not flag a violation.
    venue = make_venue(section_order=["abstract", "methods", "conclusion"])
    paper = make_paper(["Abstract", "Conclusion"])

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert result.violations == []


def test_violations_have_correct_rule_id(rule: SectionRule) -> None:
    venue = make_venue(required_sections=["abstract"])
    paper = make_paper(["Introduction"])

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    for violation in result.violations:
        assert violation.rule_id == rule.rule_id
