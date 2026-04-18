from __future__ import annotations

from unittest.mock import MagicMock, patch

import pytest

from backend.app.paper_analysis.models.enums import ReferenceSource, Severity
from backend.app.paper_analysis.models.paper import Paper
from backend.app.paper_analysis.models.parsed_field import ParsedField
from backend.app.paper_analysis.models.profiles import VenueProfile
from backend.app.paper_analysis.models.reference import Reference
from backend.app.paper_analysis.models.rules import CheckContext
from backend.app.paper_analysis.models.specs import FormatSpec, ReferenceSpec
from backend.app.paper_analysis.reference_checker.rules.crossref_validation_rule import (
    CrossRefValidationRule,
)


# ------------------------------------------------------------------ helpers

def make_venue(verify: bool) -> VenueProfile:
    return VenueProfile(
        id="test",
        format_spec=FormatSpec(id="f", style_id="generic"),
        reference_spec=ReferenceSpec(id="r", verify_via_crossref=verify),
    )


def make_ref(
    key: str,
    doi: str | None = None,
    title: str | None = None,
    year: int | None = None,
    source: ReferenceSource = ReferenceSource.BIB_FILE,
) -> Reference:
    ref = Reference(citation_key=key, source=source)
    if doi is not None:
        ref.doi = ParsedField(value=doi, confidence=0.95)
    if title is not None:
        ref.title = ParsedField(value=title, confidence=1.0)
    if year is not None:
        ref.year = ParsedField(value=year, confidence=1.0)
    return ref


def make_paper(references: list[Reference]) -> Paper:
    paper = Paper(id="p1", source_project_name="test")
    paper.references = ParsedField(value=references, confidence=1.0)
    return paper


def crossref_record(title: str, year: int) -> dict:
    return {
        "title": [title],
        "published": {"date-parts": [[year]]},
    }


@pytest.fixture
def rule() -> CrossRefValidationRule:
    return CrossRefValidationRule()


# ------------------------------------------------------------------ tests

def test_rule_id_is_class_name(rule: CrossRefValidationRule) -> None:
    assert rule.rule_id == "CrossRefValidationRule"


def test_skipped_when_verify_via_crossref_is_false(rule) -> None:
    venue = make_venue(verify=False)
    paper = make_paper([make_ref("smith2020", doi="10.1234/test")])
    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert result.violations == []


def test_info_when_bib_file_ref_has_no_doi(rule) -> None:
    venue = make_venue(verify=True)
    paper = make_paper([make_ref("smith2020", source=ReferenceSource.BIB_FILE)])
    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed  # INFO only
    infos = [v for v in result.violations if v.severity == Severity.INFO]
    assert len(infos) == 1
    assert "no DOI" in infos[0].message


def test_bibitem_with_no_doi_skipped_silently(rule) -> None:
    venue = make_venue(verify=True)
    paper = make_paper([make_ref("smith2020", source=ReferenceSource.BIBITEM)])
    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert result.violations == []


def test_passes_when_doi_title_and_year_match(rule) -> None:
    venue = make_venue(verify=True)
    ref = make_ref("smith2020", doi="10.1234/test", title="A Great Paper", year=2020)
    paper = make_paper([ref])

    with patch.object(rule, "_fetch_crossref", return_value=crossref_record("A Great Paper", 2020)):
        result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert result.violations == []


def test_error_when_doi_not_found_in_crossref(rule) -> None:
    from backend.app.paper_analysis.reference_checker.rules.crossref_validation_rule import (
        _CrossRefNotFound,
    )
    venue = make_venue(verify=True)
    ref = make_ref("smith2020", doi="10.9999/bad")
    paper = make_paper([ref])

    with patch.object(rule, "_fetch_crossref", side_effect=_CrossRefNotFound()):
        result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert not result.passed
    errors = [v for v in result.violations if v.severity == Severity.ERROR]
    assert len(errors) == 1
    assert "10.9999/bad" in errors[0].message


def test_warning_when_crossref_request_fails(rule) -> None:
    from backend.app.paper_analysis.reference_checker.rules.crossref_validation_rule import (
        _CrossRefError,
    )
    venue = make_venue(verify=True)
    ref = make_ref("smith2020", doi="10.1234/test")
    paper = make_paper([ref])

    with patch.object(rule, "_fetch_crossref", side_effect=_CrossRefError("timeout")):
        result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert not result.passed
    warnings = [v for v in result.violations if v.severity == Severity.WARNING]
    assert len(warnings) == 1
    assert "smith2020" in warnings[0].message


def test_warning_on_title_mismatch(rule) -> None:
    venue = make_venue(verify=True)
    ref = make_ref("smith2020", doi="10.1234/test", title="My Paper Title")
    paper = make_paper([ref])

    with patch.object(rule, "_fetch_crossref", return_value=crossref_record("Different Title", 2020)):
        result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert not result.passed
    warnings = [v for v in result.violations if v.severity == Severity.WARNING]
    assert any("Title mismatch" in w.message for w in warnings)


def test_warning_on_year_mismatch(rule) -> None:
    venue = make_venue(verify=True)
    ref = make_ref("smith2020", doi="10.1234/test", title="A Paper", year=2020)
    paper = make_paper([ref])

    with patch.object(rule, "_fetch_crossref", return_value=crossref_record("A Paper", 2019)):
        result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert not result.passed
    warnings = [v for v in result.violations if v.severity == Severity.WARNING]
    assert any("Year mismatch" in w.message for w in warnings)


def test_title_comparison_is_case_insensitive(rule) -> None:
    venue = make_venue(verify=True)
    ref = make_ref("smith2020", doi="10.1234/test", title="A Great Paper")
    paper = make_paper([ref])

    with patch.object(rule, "_fetch_crossref", return_value=crossref_record("a great paper", 2020)):
        result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed


def test_no_title_on_ref_skips_title_check(rule) -> None:
    venue = make_venue(verify=True)
    ref = make_ref("smith2020", doi="10.1234/test", year=2020)
    paper = make_paper([ref])

    with patch.object(rule, "_fetch_crossref", return_value=crossref_record("Some Title", 2020)):
        result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed


def test_violation_rule_ids_match(rule) -> None:
    from backend.app.paper_analysis.reference_checker.rules.crossref_validation_rule import (
        _CrossRefNotFound,
    )
    venue = make_venue(verify=True)
    paper = make_paper([make_ref("r1", doi="10.bad/doi"), make_ref("r2")])

    with patch.object(rule, "_fetch_crossref", side_effect=_CrossRefNotFound()):
        result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    for violation in result.violations:
        assert violation.rule_id == rule.rule_id
