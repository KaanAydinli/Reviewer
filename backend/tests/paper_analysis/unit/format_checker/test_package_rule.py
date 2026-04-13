from __future__ import annotations

import pytest

from backend.app.paper_analysis.format_checker.rules.package_rule import PackageRule
from backend.app.paper_analysis.models.enums import Severity
from backend.app.paper_analysis.models.paper import Paper
from backend.app.paper_analysis.models.paper_format import PaperFormat
from backend.app.paper_analysis.models.parsed_field import ParsedField
from backend.app.paper_analysis.models.profiles import VenueProfile
from backend.app.paper_analysis.models.rules import CheckContext
from backend.app.paper_analysis.models.specs import FormatSpec, ReferenceSpec


def make_venue(
    *,
    required_packages: list[str] | None = None,
    forbidden_packages: list[str] | None = None,
) -> VenueProfile:
    return VenueProfile(
        id="test",
        format_spec=FormatSpec(
            id="f",
            style_id="generic",
            required_packages=required_packages or [],
            forbidden_packages=forbidden_packages or [],
        ),
        reference_spec=ReferenceSpec(id="r"),
    )


def make_paper(*, packages: list[str] | None = None) -> Paper:
    paper = Paper(id="p1", source_project_name="test")
    paper.paper_format = PaperFormat(
        packages=ParsedField(value=packages or [], confidence=1.0),
    )
    return paper


@pytest.fixture
def rule() -> PackageRule:
    return PackageRule()


def test_rule_id_is_class_name(rule: PackageRule) -> None:
    assert rule.rule_id == "PackageRule"


def test_passes_when_required_packages_present_and_no_forbidden(rule: PackageRule) -> None:
    venue = make_venue(required_packages=["acl", "times"])
    paper = make_paper(packages=["acl", "times", "graphicx"])

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert result.violations == []


def test_warning_for_each_missing_required_package(rule: PackageRule) -> None:
    venue = make_venue(required_packages=["acl", "times"])
    paper = make_paper(packages=["graphicx"])

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    warnings = [v for v in result.violations if v.severity == Severity.WARNING]
    assert len(warnings) == 2
    assert {v.message for v in warnings} == {
        "Required package 'acl' is missing.",
        "Required package 'times' is missing.",
    }


def test_error_for_each_forbidden_package_present(rule: PackageRule) -> None:
    venue = make_venue(forbidden_packages=["geometry", "fullpage"])
    paper = make_paper(packages=["geometry", "graphicx", "fullpage"])

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert not result.passed
    errors = [v for v in result.violations if v.severity == Severity.ERROR]
    assert len(errors) == 2
    assert {v.message for v in errors} == {
        "Forbidden package 'geometry' is present.",
        "Forbidden package 'fullpage' is present.",
    }


def test_mixed_missing_required_and_forbidden_present(rule: PackageRule) -> None:
    venue = make_venue(
        required_packages=["acl", "times"],
        forbidden_packages=["geometry"],
    )
    paper = make_paper(packages=["acl", "geometry"])

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert not result.passed
    warnings = [v for v in result.violations if v.severity == Severity.WARNING]
    errors = [v for v in result.violations if v.severity == Severity.ERROR]
    assert len(warnings) == 1
    assert len(errors) == 1
    assert warnings[0].message == "Required package 'times' is missing."
    assert errors[0].message == "Forbidden package 'geometry' is present."


def test_duplicate_package_entries_produce_single_violation(rule: PackageRule) -> None:
    venue = make_venue(forbidden_packages=["geometry"])
    paper = make_paper(packages=["geometry", "geometry", "graphicx"])

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    errors = [v for v in result.violations if v.severity == Severity.ERROR]
    assert len(errors) == 1
    assert errors[0].message == "Forbidden package 'geometry' is present."


def test_violations_have_correct_rule_id(rule: PackageRule) -> None:
    venue = make_venue(required_packages=["acl"], forbidden_packages=["geometry"])
    paper = make_paper(packages=["geometry"])

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    for violation in result.violations:
        assert violation.rule_id == rule.rule_id


def test_violation_order_is_deterministic(rule: PackageRule) -> None:
    venue = make_venue(
        required_packages=["z_req", "a_req"],
        forbidden_packages=["z_forbid", "a_forbid"],
    )
    paper = make_paper(packages=["z_forbid", "a_forbid"])

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    warnings = [v for v in result.violations if v.severity == Severity.WARNING]
    errors = [v for v in result.violations if v.severity == Severity.ERROR]

    assert warnings[0].message < warnings[1].message
    assert errors[0].message < errors[1].message
