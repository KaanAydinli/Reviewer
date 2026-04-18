"""
Integration tests: PaperParser.parse() → ReferenceChecker.run_check()
Exercises the full pipeline from LaTeX fixture to ReferenceReport.
"""
from __future__ import annotations

from pathlib import Path

import pytest

from backend.app.paper_analysis.models.enums import CitationOrdering, ProjectFileType, Severity
from backend.app.paper_analysis.models.profiles import VenueProfile
from backend.app.paper_analysis.models.project import OverleafProject, ProjectFile
from backend.app.paper_analysis.models.specs import FormatSpec, ReferenceSpec
from backend.app.paper_analysis.parser.paper_parser import PaperParser
from backend.app.paper_analysis.reference_checker.reference_checker import ReferenceChecker

FIXTURES = Path(__file__).parent.parent / "fixtures"


# ------------------------------------------------------------------ helpers

def load_fixture(name: str) -> OverleafProject:
    fixture_dir = FIXTURES / name
    main_tex = (fixture_dir / "main.tex").read_text(encoding="utf-8")
    main_file = ProjectFile(
        name="main.tex", path="main.tex",
        content=main_tex, type=ProjectFileType.MAIN_TEX,
    )
    project_files: list[ProjectFile] = []
    for bib_path in fixture_dir.glob("*.bib"):
        project_files.append(ProjectFile(
            name=bib_path.name, path=bib_path.name,
            content=bib_path.read_text(encoding="utf-8"),
            type=ProjectFileType.BIB,
        ))
    return OverleafProject(main_tex_file=main_file, project_files=project_files)


def run(fixture: str, ordering: CitationOrdering = CitationOrdering.NONE) -> tuple:
    """Parse fixture and run reference checker. Returns (paper, report)."""
    venue = VenueProfile(
        id="test",
        format_spec=FormatSpec(id="f", style_id="generic"),
        reference_spec=ReferenceSpec(id="r", citation_ordering=ordering),
    )
    project = load_fixture(fixture)
    parse_result = PaperParser().parse("test-id", project, venue)
    assert parse_result.paper is not None
    report = ReferenceChecker().run_check(parse_result.paper, venue)
    return parse_result.paper, report


# ================================================================== Group 1: Compliant

def test_bib_all_cited_numbered_is_compliant() -> None:
    _, report = run("rc_bib_all_cited_numbered", CitationOrdering.NUMBERED)
    assert report.is_compliant
    assert report.total_references_checked == 3


def test_bib_all_cited_author_year_is_compliant() -> None:
    _, report = run("rc_bib_all_cited_author_year", CitationOrdering.AUTHOR_YEAR)
    assert report.is_compliant
    assert report.total_references_checked == 3


def test_bibitem_all_cited_is_compliant() -> None:
    _, report = run("rc_bibitem_all_cited")
    assert report.is_compliant
    assert report.total_references_checked == 3


def test_bib_with_doi_is_compliant() -> None:
    _, report = run("rc_bib_with_doi")
    assert report.is_compliant
    assert report.total_references_checked == 2


def test_bib_single_ref_is_compliant() -> None:
    _, report = run("rc_bib_single_ref", CitationOrdering.NUMBERED)
    assert report.is_compliant
    assert report.total_references_checked == 1


# ================================================================== Group 2: Existence problems

def test_bib_missing_key_is_non_compliant() -> None:
    _, report = run("rc_bib_missing_key")
    assert not report.is_compliant
    errors = [v for v in report.violations if v.severity == Severity.ERROR]
    assert any("brown2019" in v.message for v in errors)


def test_bib_orphaned_entries_is_compliant() -> None:
    # Orphaned entry → INFO only → still compliant
    _, report = run("rc_bib_orphaned_entries")
    assert report.is_compliant
    infos = [v for v in report.violations if v.severity == Severity.INFO]
    assert any("brown2019" in v.message for v in infos)


def test_bib_no_citations_in_text_is_non_compliant() -> None:
    _, report = run("rc_bib_no_citations_in_text")
    assert not report.is_compliant
    warnings = [v for v in report.violations if v.severity == Severity.WARNING]
    assert any("in-text citations" in v.message.lower() for v in warnings)


def test_bibitem_missing_key_is_non_compliant() -> None:
    _, report = run("rc_bibitem_missing_key")
    assert not report.is_compliant
    errors = [v for v in report.violations if v.severity == Severity.ERROR]
    assert len(errors) >= 1


def test_bib_multiple_missing_keys_produces_one_error_per_key() -> None:
    _, report = run("rc_bib_multiple_missing_keys")
    assert not report.is_compliant
    errors = [v for v in report.violations if v.severity == Severity.ERROR]
    assert len(errors) >= 3


# ================================================================== Group 3: Order violations

def test_bib_citation_out_of_order_is_non_compliant() -> None:
    _, report = run("rc_bib_citation_out_of_order", CitationOrdering.NUMBERED)
    assert not report.is_compliant
    errors = [v for v in report.violations if v.severity == Severity.ERROR]
    assert len(errors) >= 1


def test_bib_list_out_of_order_numbered_is_non_compliant() -> None:
    _, report = run("rc_bib_list_out_of_order_numbered", CitationOrdering.NUMBERED)
    assert not report.is_compliant


def test_bib_list_out_of_order_author_year_is_non_compliant() -> None:
    _, report = run("rc_bib_list_out_of_order_author_year", CitationOrdering.AUTHOR_YEAR)
    assert not report.is_compliant
    errors = [v for v in report.violations if v.severity == Severity.ERROR]
    assert len(errors) >= 1


def test_bib_citation_order_ignored_for_author_year() -> None:
    # Same in-text order violation but author-year → CitationOrderRule skipped → compliant
    _, report = run("rc_bib_citation_order_correct_author_year", CitationOrdering.AUTHOR_YEAR)
    assert report.is_compliant


# ================================================================== Group 4: Detection failures

def test_no_bibliography_short_circuits() -> None:
    _, report = run("rc_no_bibliography")
    assert not report.is_compliant
    # Only ReferenceDetectionRule ran
    assert report.total_rules_checked == 1


def test_no_citation_style_produces_warning() -> None:
    _, report = run("rc_no_citation_style")
    assert not report.is_compliant
    warnings = [v for v in report.violations if v.severity == Severity.WARNING]
    assert any("citation style" in v.message.lower() for v in warnings)


def test_empty_bibliography_short_circuits() -> None:
    _, report = run("rc_empty_bibliography")
    assert not report.is_compliant
    assert report.total_rules_checked == 1


# ================================================================== Group 5: Edge cases

def test_bib_duplicate_cite_no_duplicate_violations() -> None:
    _, report = run("rc_bib_duplicate_cite_same_key")
    assert report.is_compliant
    errors = [v for v in report.violations if v.severity == Severity.ERROR]
    assert len(errors) == 0


def test_bib_orphan_info_only_is_compliant() -> None:
    _, report = run("rc_bib_orphan_info_only")
    assert report.is_compliant
    infos = [v for v in report.violations if v.severity == Severity.INFO]
    assert len(infos) >= 2


def test_bibitem_no_doi_is_compliant() -> None:
    _, report = run("rc_bibitem_no_doi")
    assert report.is_compliant


# ================================================================== Bibitem-only group

def test_bibitem_ordered_numbered_is_compliant() -> None:
    _, report = run("rc_bibitem_ordered_numbered", CitationOrdering.NUMBERED)
    assert report.is_compliant
    assert report.total_references_checked == 3


def test_bibitem_list_out_of_order_is_non_compliant() -> None:
    _, report = run("rc_bibitem_list_out_of_order", CitationOrdering.NUMBERED)
    assert not report.is_compliant


def test_bibitem_orphan_is_compliant() -> None:
    # brown2019 is orphan → INFO only → compliant
    _, report = run("rc_bibitem_orphan")
    assert report.is_compliant
    infos = [v for v in report.violations if v.severity == Severity.INFO]
    assert any("brown2019" in v.message for v in infos)


def test_bibitem_no_citations_in_text_is_non_compliant() -> None:
    _, report = run("rc_bibitem_no_citations_in_text")
    assert not report.is_compliant
    warnings = [v for v in report.violations if v.severity == Severity.WARNING]
    assert any("in-text citations" in v.message.lower() for v in warnings)


def test_bibitem_multiple_missing_keys_is_non_compliant() -> None:
    _, report = run("rc_bibitem_multiple_missing_keys")
    assert not report.is_compliant
    errors = [v for v in report.violations if v.severity == Severity.ERROR]
    assert len(errors) >= 3


def test_bibitem_no_style_warns_on_citation_style() -> None:
    _, report = run("rc_bibitem_no_style")
    warnings = [v for v in report.violations if v.severity == Severity.WARNING]
    assert any("citation style" in v.message.lower() for v in warnings)


def test_bibitem_duplicate_cite_no_duplicate_violations() -> None:
    _, report = run("rc_bibitem_duplicate_cite")
    assert report.is_compliant
    errors = [v for v in report.violations if v.severity == Severity.ERROR]
    assert len(errors) == 0


def test_bibitem_with_doi_is_compliant() -> None:
    _, report = run("rc_bibitem_with_doi")
    assert report.is_compliant
