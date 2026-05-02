"""
Integration tests: PaperParser.parse() → ReferenceChecker.run_check()
Exercises the full pipeline from LaTeX fixture to ReferenceReport.
"""
from __future__ import annotations

from pathlib import Path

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


def build_project(main_tex: str, bib_tex: str | None = None) -> OverleafProject:
    main_file = ProjectFile(
        name="main.tex",
        path="main.tex",
        content=main_tex,
        type=ProjectFileType.MAIN_TEX,
    )
    project_files: list[ProjectFile] = []
    if bib_tex is not None:
        project_files.append(ProjectFile(
            name="references.bib",
            path="references.bib",
            content=bib_tex,
            type=ProjectFileType.BIB,
        ))
    return OverleafProject(main_tex_file=main_file, project_files=project_files)


def run(
    fixture: str,
    ordering: CitationOrdering = CitationOrdering.NONE,
    min_abstract_words: int | None = None,
    max_abstract_words: int | None = None,
) -> tuple:
    """Parse fixture and run reference checker. Returns (paper, report)."""
    venue = VenueProfile(
        id="test",
        format_spec=FormatSpec(
            id="f",
            style_id="generic",
            min_abstract_words=min_abstract_words,
            max_abstract_words=max_abstract_words,
        ),
        reference_spec=ReferenceSpec(id="r", citation_ordering=ordering),
    )
    project = load_fixture(fixture)
    parse_result = PaperParser().parse("test-id", project, venue)
    assert parse_result.paper is not None
    report = ReferenceChecker().run_check(parse_result.paper, venue)
    return parse_result.paper, report


def run_project(
    project: OverleafProject,
    ordering: CitationOrdering = CitationOrdering.NONE,
    min_abstract_words: int | None = None,
    max_abstract_words: int | None = None,
) -> tuple:
    venue = VenueProfile(
        id="test",
        format_spec=FormatSpec(
            id="f",
            style_id="generic",
            min_abstract_words=min_abstract_words,
            max_abstract_words=max_abstract_words,
        ),
        reference_spec=ReferenceSpec(id="r", citation_ordering=ordering),
    )
    parse_result = PaperParser().parse("test-id", project, venue)
    assert parse_result.paper is not None
    report = ReferenceChecker().run_check(parse_result.paper, venue)
    return parse_result.paper, report


def _violations_by_severity(report, severity: Severity):
    return [v for v in report.violations if v.severity == severity]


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


def test_reference_checker_accepts_compliant_abstract_length() -> None:
    project = build_project(
        r"""
\documentclass{article}
\bibliographystyle{plain}

\begin{document}
\title{Abstract Test}
\author{Test Author}
\maketitle

\begin{abstract}
This abstract has enough words to satisfy the configured limit while remaining short.
\end{abstract}

\section{Introduction}
We build on prior work by Smith \cite{smith2020}.

\bibliography{references}
\end{document}
""",
        """
@article{smith2020,
  title={Test Reference},
  author={Smith, Jane},
  journal={Test Journal},
  year={2020}
}
""",
    )
    paper, report = run_project(
        project,
        CitationOrdering.NUMBERED,
        min_abstract_words=5,
        max_abstract_words=100,
    )
    assert paper.abstract_word_count.value is not None
    assert report.is_compliant
    assert not any(v.rule_id == "AbstractLengthRule" for v in report.violations)


def test_reference_checker_reports_abstract_length_violation() -> None:
    project = build_project(
        r"""
\documentclass{article}
\bibliographystyle{plain}

\begin{document}
\title{Abstract Test}
\author{Test Author}
\maketitle

\begin{abstract}
This abstract intentionally contains several words so the reference checker can flag it when the allowed maximum is tiny.
\end{abstract}

\section{Introduction}
We build on prior work by Smith \cite{smith2020}.

\bibliography{references}
\end{document}
""",
        """
@article{smith2020,
  title={Test Reference},
  author={Smith, Jane},
  journal={Test Journal},
  year={2020}
}
""",
    )
    paper, report = run_project(
        project,
        CitationOrdering.NUMBERED,
        max_abstract_words=3,
    )
    assert paper.abstract_word_count.value is not None
    assert not report.is_compliant
    errors = [v for v in report.violations if v.rule_id == "AbstractLengthRule"]
    assert len(errors) == 1
    assert errors[0].severity == Severity.ERROR
    assert "exceeds the maximum" in errors[0].message.lower()


# ================================================================== Group 2: Existence problems

def test_bib_missing_key_is_non_compliant() -> None:
    _, report = run("rc_bib_missing_key")
    assert not report.is_compliant
    errors = _violations_by_severity(report, Severity.ERROR)
    assert len(errors) == 1
    assert errors[0].rule_id == "CitationExistenceRule"
    assert "brown2019" in errors[0].message


def test_bib_orphaned_entries_is_compliant() -> None:
    # Orphaned entry → INFO only → still compliant
    _, report = run("rc_bib_orphaned_entries")
    assert report.is_compliant
    infos = _violations_by_severity(report, Severity.INFO)
    assert len(infos) == 1
    assert infos[0].rule_id == "CitationExistenceRule"
    assert "brown2019" in infos[0].message


def test_bib_no_citations_in_text_is_non_compliant() -> None:
    _, report = run("rc_bib_no_citations_in_text")
    assert not report.is_compliant
    warnings = _violations_by_severity(report, Severity.WARNING)
    assert len(warnings) == 1
    assert warnings[0].rule_id == "CitationExistenceRule"
    assert "in-text citations" in warnings[0].message.lower()


def test_bibitem_missing_key_is_non_compliant() -> None:
    _, report = run("rc_bibitem_missing_key")
    assert not report.is_compliant
    errors = _violations_by_severity(report, Severity.ERROR)
    assert len(errors) == 1
    assert errors[0].rule_id == "CitationExistenceRule"
    assert "brown2019" in errors[0].message


def test_bib_multiple_missing_keys_produces_one_error_per_key() -> None:
    _, report = run("rc_bib_multiple_missing_keys")
    assert not report.is_compliant
    errors = _violations_by_severity(report, Severity.ERROR)
    assert len(errors) == 3
    assert {v.rule_id for v in errors} == {"CitationExistenceRule"}
    assert {key for v in errors for key in ("brown2019", "clarke2022", "jones2021") if key in v.message} == {
        "brown2019",
        "clarke2022",
        "jones2021",
    }


# ================================================================== Group 3: Order violations

def test_bib_citation_out_of_order_is_non_compliant() -> None:
    _, report = run("rc_bib_citation_out_of_order", CitationOrdering.NUMBERED)
    assert not report.is_compliant
    errors = _violations_by_severity(report, Severity.ERROR)
    assert len(errors) == 2
    assert {v.rule_id for v in errors} == {"CitationOrderRule", "ReferenceListOrderRule"}
    assert any(v.rule_id == "CitationOrderRule" and "smith2020" in v.message for v in errors)
    assert any(v.rule_id == "ReferenceListOrderRule" and "jones2021" in v.message for v in errors)


def test_bib_list_out_of_order_numbered_is_non_compliant() -> None:
    _, report = run("rc_bib_list_out_of_order_numbered", CitationOrdering.NUMBERED)
    assert not report.is_compliant
    errors = _violations_by_severity(report, Severity.ERROR)
    assert len(errors) == 2
    assert {v.rule_id for v in errors} == {"CitationOrderRule", "ReferenceListOrderRule"}
    assert any(v.rule_id == "CitationOrderRule" and "jones2021" in v.message for v in errors)
    assert any(v.rule_id == "ReferenceListOrderRule" and "smith2020" in v.message for v in errors)


def test_bib_list_out_of_order_author_year_is_non_compliant() -> None:
    _, report = run("rc_bib_list_out_of_order_author_year", CitationOrdering.AUTHOR_YEAR)
    assert not report.is_compliant
    errors = _violations_by_severity(report, Severity.ERROR)
    assert len(errors) == 1
    assert errors[0].rule_id == "ReferenceListOrderRule"
    assert "adams2018" in errors[0].message


def test_bib_citation_order_ignored_for_author_year() -> None:
    # Same in-text order violation but author-year → CitationOrderRule skipped → compliant
    _, report = run("rc_bib_citation_order_correct_author_year", CitationOrdering.AUTHOR_YEAR)
    assert report.is_compliant


# ================================================================== Group 4: Detection failures

def test_no_bibliography_short_circuits() -> None:
    _, report = run("rc_no_bibliography")
    assert not report.is_compliant
    # AbstractLengthRule runs first, then ReferenceDetectionRule fails and stops the rest.
    assert report.total_rules_checked == 2


def test_no_citation_style_produces_warning() -> None:
    _, report = run("rc_no_citation_style")
    assert not report.is_compliant
    warnings = _violations_by_severity(report, Severity.WARNING)
    assert len(warnings) == 1
    assert warnings[0].rule_id == "ReferenceDetectionRule"
    assert "citation style" in warnings[0].message.lower()


def test_empty_bibliography_short_circuits() -> None:
    _, report = run("rc_empty_bibliography")
    assert not report.is_compliant
    assert report.total_rules_checked == 2


# ================================================================== Group 5: Edge cases

def test_bib_duplicate_cite_no_duplicate_violations() -> None:
    _, report = run("rc_bib_duplicate_cite_same_key")
    assert report.is_compliant
    errors = [v for v in report.violations if v.severity == Severity.ERROR]
    assert len(errors) == 0


def test_bib_orphan_info_only_is_compliant() -> None:
    _, report = run("rc_bib_orphan_info_only")
    assert report.is_compliant
    infos = _violations_by_severity(report, Severity.INFO)
    assert len(infos) == 2
    assert {v.rule_id for v in infos} == {"CitationExistenceRule"}
    assert {key for v in infos for key in ("brown2019", "jones2021") if key in v.message} == {
        "brown2019",
        "jones2021",
    }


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
    infos = _violations_by_severity(report, Severity.INFO)
    assert len(infos) == 1
    assert infos[0].rule_id == "CitationExistenceRule"
    assert "brown2019" in infos[0].message


def test_bibitem_no_citations_in_text_is_non_compliant() -> None:
    _, report = run("rc_bibitem_no_citations_in_text")
    assert not report.is_compliant
    warnings = _violations_by_severity(report, Severity.WARNING)
    assert len(warnings) == 1
    assert warnings[0].rule_id == "CitationExistenceRule"
    assert "in-text citations" in warnings[0].message.lower()


def test_bibitem_multiple_missing_keys_is_non_compliant() -> None:
    _, report = run("rc_bibitem_multiple_missing_keys")
    assert not report.is_compliant
    errors = _violations_by_severity(report, Severity.ERROR)
    assert len(errors) == 3
    assert {v.rule_id for v in errors} == {"CitationExistenceRule"}
    assert {key for v in errors for key in ("ghost2022", "missing2021", "phantom2023") if key in v.message} == {
        "ghost2022",
        "missing2021",
        "phantom2023",
    }


def test_bibitem_no_style_warns_on_citation_style() -> None:
    _, report = run("rc_bibitem_no_style")
    warnings = _violations_by_severity(report, Severity.WARNING)
    assert len(warnings) == 1
    assert warnings[0].rule_id == "ReferenceDetectionRule"
    assert "citation style" in warnings[0].message.lower()


def test_bibitem_duplicate_cite_no_duplicate_violations() -> None:
    _, report = run("rc_bibitem_duplicate_cite")
    assert report.is_compliant
    errors = [v for v in report.violations if v.severity == Severity.ERROR]
    assert len(errors) == 0


def test_bibitem_with_doi_is_compliant() -> None:
    _, report = run("rc_bibitem_with_doi")
    assert report.is_compliant


def test_bibitem_structured_is_compliant() -> None:
    _, report = run("rc_bibitem_structured")
    assert report.is_compliant
    assert report.total_references_checked == 2
    assert report.violations == []
