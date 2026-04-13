"""
End-to-end integration tests for PaperParser.parse().
Exercises the full pipeline: build_tree → metadata → sections → references → citations.
"""
import importlib.util
import os
import shutil
from pathlib import Path

import pytest

from backend.app.paper_analysis.models.enums import (
    ProjectFileType,
    ReferenceSource,
    Severity,
    SectionType,
    WordCountTarget,
)
from backend.app.paper_analysis.models.parsed_field import ParsedField
from backend.app.paper_analysis.models.parsing import ParsingIssue
from backend.app.paper_analysis.models.profiles import VenueProfile
from backend.app.paper_analysis.models.project import OverleafProject, ProjectFile
from backend.app.paper_analysis.models.specs import FormatSpec, ReferenceSpec
from backend.app.paper_analysis.parser.paper_parser import PaperParser
from backend.app.paper_analysis.parser.utils import count_visible_words_in_fragment

FIXTURES = Path(__file__).parent.parent / "fixtures"
RUN_REAL_LATEX_TESTS = os.environ.get("PAPER_ANALYSIS_RUN_REAL_LATEX_TESTS") == "1"
HAS_LATEX_DEPS = shutil.which("tectonic") is not None and importlib.util.find_spec("pypdf") is not None


# ------------------------------------------------------------------ helpers

def make_venue() -> VenueProfile:
    return VenueProfile(
        id="test",
        format_spec=FormatSpec(id="f", style_id="generic"),
        reference_spec=ReferenceSpec(id="r"),
    )


def load_project(fixture: str, bib: str | None = None, name: str = "") -> OverleafProject:
    fixture_dir = FIXTURES / fixture
    main_tex = (fixture_dir / "main.tex").read_text(encoding="utf-8")
    main_file = ProjectFile(
        name="main.tex", path="main.tex", content=main_tex, type=ProjectFileType.MAIN_TEX
    )
    project_files = []
    if bib:
        bib_content = (fixture_dir / bib).read_text(encoding="utf-8")
        project_files.append(ProjectFile(
            name=bib, path=bib, content=bib_content, type=ProjectFileType.BIB
        ))
    return OverleafProject(main_tex_file=main_file, project_files=project_files, name=name)


def load_project_tree(fixture: str, name: str = "") -> OverleafProject:
    fixture_dir = FIXTURES / fixture
    main_tex = (fixture_dir / "main.tex").read_text(encoding="utf-8")
    main_file = ProjectFile(
        name="main.tex",
        path="main.tex",
        content=main_tex,
        type=ProjectFileType.MAIN_TEX,
    )

    project_files: list[ProjectFile] = []
    for path in sorted(fixture_dir.rglob("*")):
        if not path.is_file() or path.name == "main.tex":
            continue

        rel_path = path.relative_to(fixture_dir).as_posix()
        if path.suffix == ".bib":
            file_type = ProjectFileType.BIB
        elif path.suffix == ".tex":
            file_type = ProjectFileType.TEX
        else:
            file_type = ProjectFileType.OTHER

        project_files.append(
            ProjectFile(
                name=path.name,
                path=rel_path,
                content=path.read_text(encoding="utf-8"),
                type=file_type,
            )
        )

    return OverleafProject(main_tex_file=main_file, project_files=project_files, name=name)


@pytest.fixture
def parser() -> PaperParser:
    return PaperParser()


@pytest.fixture
def venue() -> VenueProfile:
    return make_venue()


# ------------------------------------------------------------------ minimal paper

def test_parse_returns_success(parser, venue):
    project = load_project("minimal_paper", "references.bib", name="A Minimal Paper")
    result = parser.parse("paper-001", project, venue)
    assert result.success is True
    assert result.paper is not None


def test_parse_sets_paper_id(parser, venue):
    project = load_project("minimal_paper", "references.bib")
    result = parser.parse("paper-001", project, venue)
    assert result.paper.id == "paper-001"


def test_parse_extracts_title(parser, venue):
    project = load_project("minimal_paper", "references.bib") 
    result = parser.parse("paper-001", project, venue)
    assert result.paper.title.value == "A Minimal Paper"
    assert result.paper.title.confidence == 1.0


def test_parse_extracts_authors(parser, venue):
    project = load_project("minimal_paper", "references.bib")
    result = parser.parse("paper-001", project, venue)
    authors = result.paper.authors.value
    assert len(authors) == 2
    surnames = {a.surname for a in authors}
    assert "Doe" in surnames
    assert "Smith" in surnames


def test_parse_detects_citation_style(parser, venue):
    project = load_project("minimal_paper", "references.bib")
    result = parser.parse("paper-001", project, venue)
    assert result.paper.citation_style.value == "plain"
    assert result.paper.citation_style.confidence == 1.0


def test_parse_extracts_sections(parser, venue):
    project = load_project("minimal_paper", "references.bib")
    result = parser.parse("paper-001", project, venue)
    sections = result.paper.sections.value
    types = [s.type for s in sections]
    assert SectionType.ABSTRACT in types
    assert SectionType.INTRODUCTION in types


def test_parse_extracts_references(parser, venue):
    project = load_project("minimal_paper", "references.bib")
    result = parser.parse("paper-001", project, venue)
    refs = result.paper.references.value
    assert len(refs) == 2
    assert all(r.source == ReferenceSource.BIB_FILE for r in refs)


def test_parse_extracts_citations(parser, venue):
    project = load_project("minimal_paper", "references.bib")
    result = parser.parse("paper-001", project, venue)
    citations = result.paper.citations.value
    keys = {c.key for c in citations}
    assert "smith2020" in keys
    assert "jones2019" in keys


def test_parse_project_name_used_as_title_fallback(parser, venue):
    project = load_project("metadata_no_explicit_metadata", name="Fallback Title")
    result = parser.parse("paper-001", project, venue)
    assert result.paper.title.value == "Fallback Title"
    assert result.paper.title.confidence == 0.6


def test_parse_attaches_page_count_from_compiler(parser, venue, monkeypatch):
    project = load_project("minimal_paper", "references.bib")

    monkeypatch.setattr(
        "backend.app.paper_analysis.parser.paper_parser.LatexCompiler.get_page_count",
        lambda self, project: (ParsedField(value=7, confidence=1.0, raw_segment="main.pdf"), []),
    )

    result = parser.parse("paper-001", project, venue)

    assert result.paper.page_count.value == 7
    assert result.paper.page_count.confidence == 1.0


def test_parse_keeps_fallback_page_count_warning(parser, venue, monkeypatch):
    project = load_project("minimal_paper", "references.bib")

    monkeypatch.setattr(
        "backend.app.paper_analysis.parser.paper_parser.LatexCompiler.get_page_count",
        lambda self, project: (
            ParsedField(value=None, confidence=0.0),
            [
                ParsingIssue(
                    message="Failed to compile LaTeX project for page count.",
                    severity=Severity.WARNING,
                    source="LatexCompiler",
                )
            ],
        ),
    )

    result = parser.parse("paper-001", project, venue)

    assert result.paper.page_count.value is None
    assert result.paper.page_count.confidence == 0.0
    assert any(
        issue.source == "LatexCompiler"
        and issue.severity == Severity.WARNING
        and "page count" in issue.message
        for issue in result.issues
    )


def test_parse_sets_total_paper_word_count_independent_of_venue_policy(parser, monkeypatch):
    project = load_project("minimal_paper", "references.bib")
    venue_with_abstract = VenueProfile(
        id="test",
        format_spec=FormatSpec(
            id="f",
            style_id="generic",
            word_count_target=WordCountTarget.BODY_PLUS_ABSTRACT,
            include_references_in_word_count=False,
        ),
        reference_spec=ReferenceSpec(id="r"),
    )

    monkeypatch.setattr(
        "backend.app.paper_analysis.parser.paper_parser.LatexCompiler.get_page_count",
        lambda self, project: (ParsedField(value=1, confidence=1.0, raw_segment="main.pdf"), []),
    )

    result_with_abstract = parser.parse("paper-001", project, venue_with_abstract)
    abstract_section = next(
        section
        for section in result_with_abstract.paper.sections.value
        if section.type == SectionType.ABSTRACT
    )

    venue_body_only = VenueProfile(
        id="test",
        format_spec=FormatSpec(
            id="f",
            style_id="generic",
            word_count_target=WordCountTarget.BODY,
            include_references_in_word_count=False,
        ),
        reference_spec=ReferenceSpec(id="r"),
    )
    result_body_only = parser.parse("paper-001", project, venue_body_only)

    assert result_with_abstract.paper.word_count.value is not None
    assert result_body_only.paper.word_count.value is not None
    assert result_with_abstract.paper.word_count.value == result_body_only.paper.word_count.value
    assert result_with_abstract.paper.abstract_word_count.value == abstract_section.word_count.value


def test_parse_paper_word_count_includes_title_and_author_block(parser, monkeypatch):
    project = load_project("minimal_paper", "references.bib")
    venue = VenueProfile(
        id="test",
        format_spec=FormatSpec(
            id="f",
            style_id="generic",
            word_count_target=WordCountTarget.BODY_PLUS_ABSTRACT,
            include_references_in_word_count=False,
        ),
        reference_spec=ReferenceSpec(id="r"),
    )

    monkeypatch.setattr(
        "backend.app.paper_analysis.parser.paper_parser.LatexCompiler.get_page_count",
        lambda self, project: (ParsedField(value=1, confidence=1.0, raw_segment="main.pdf"), []),
    )

    result = parser.parse("paper-001", project, venue)

    front_matter_words = count_visible_words_in_fragment(result.paper.title.raw_segment)
    front_matter_words += count_visible_words_in_fragment(result.paper.authors.raw_segment)
    section_words = sum(section.word_count.value or 0 for section in result.paper.sections.value)

    assert front_matter_words == 7
    assert result.paper.front_matter_word_count.value == front_matter_words
    assert result.paper.word_count.value == section_words + front_matter_words


def test_parse_sets_abstract_and_appendix_word_counts(parser, monkeypatch):
    project = load_project("section_appendix")
    venue = VenueProfile(
        id="test",
        format_spec=FormatSpec(
            id="f",
            style_id="generic",
            word_count_target=WordCountTarget.BODY_PLUS_ABSTRACT,
            include_appendices_in_word_count=False,
        ),
        reference_spec=ReferenceSpec(id="r"),
    )

    monkeypatch.setattr(
        "backend.app.paper_analysis.parser.paper_parser.LatexCompiler.get_page_count",
        lambda self, project: (ParsedField(value=1, confidence=1.0, raw_segment="main.pdf"), []),
    )

    result = parser.parse("paper-appendix", project, venue)

    appendix_sections = [section for section in result.paper.sections.value if section.is_appendix]
    assert result.paper.abstract_word_count.value == 0
    assert result.paper.appendix_word_count.value == sum(
        section.word_count.value or 0 for section in appendix_sections
    )
    assert result.paper.appendix_word_count.value > 0
    assert result.paper.word_count.value == (
        sum(section.word_count.value or 0 for section in result.paper.sections.value)
        + count_visible_words_in_fragment(result.paper.title.raw_segment)
        + count_visible_words_in_fragment(result.paper.authors.raw_segment)
    )


# ------------------------------------------------------------------ multi-file paper

def test_parse_multi_file_resolves_inputs(parser, venue):
    fixture_dir = FIXTURES / "multi_file_paper"
    main_tex = (fixture_dir / "main.tex").read_text(encoding="utf-8")
    bib_content = (fixture_dir / "references.bib").read_text(encoding="utf-8")
    intro_content = (fixture_dir / "sections/introduction.tex").read_text(encoding="utf-8")
    rw_content = (fixture_dir / "sections/related_work.tex").read_text(encoding="utf-8")

    project = OverleafProject(
        main_tex_file=ProjectFile("main.tex", "main.tex", main_tex, ProjectFileType.MAIN_TEX),
        project_files=[
            ProjectFile("references.bib", "references.bib", bib_content, ProjectFileType.BIB),
            ProjectFile("introduction.tex", "sections/introduction.tex", intro_content, ProjectFileType.TEX),
            ProjectFile("related_work.tex", "sections/related_work.tex", rw_content, ProjectFileType.TEX),
        ],
        name="Multi File Paper",
    )

    result = parser.parse("paper-002", project, venue)
    assert result.success is True
    section_titles = [s.title.value for s in result.paper.sections.value]
    assert any("Introduction" in t for t in section_titles)


def test_parse_preserves_leading_unsectioned_content_as_level_zero_section(parser, monkeypatch):
    project = load_project("section_leading_unsectioned")
    venue = make_venue()

    monkeypatch.setattr(
        "backend.app.paper_analysis.parser.paper_parser.LatexCompiler.get_page_count",
        lambda self, project: (ParsedField(value=1, confidence=1.0, raw_segment="main.pdf"), []),
    )

    result = parser.parse("paper-003", project, venue)

    first_section = result.paper.sections.value[0]
    assert first_section.level == 0
    assert first_section.title.value == "Unsectioned Content"
    assert first_section.word_count.value is not None
    assert first_section.word_count.value > 0


def test_parse_complex_fixture_exercises_whole_pipeline(parser, monkeypatch):
    project = load_project_tree("complex_paper", name="Complex Parser Fixture")
    venue = VenueProfile(
        id="test",
        format_spec=FormatSpec(
            id="f",
            style_id="generic",
            word_count_target=WordCountTarget.BODY_PLUS_ABSTRACT,
            include_references_in_word_count=False,
            include_appendices_in_word_count=False,
            include_footnotes_in_word_count=True,
        ),
        reference_spec=ReferenceSpec(id="r"),
    )

    monkeypatch.setattr(
        "backend.app.paper_analysis.parser.paper_parser.LatexCompiler.get_page_count",
        lambda self, project: (ParsedField(value=3, confidence=1.0, raw_segment="main.pdf"), []),
    )

    result = parser.parse("paper-complex", project, venue)

    assert result.success is True
    assert result.paper.title.value == "Complex Parser Fixture"
    assert len(result.paper.authors.value) == 2
    assert result.paper.page_count.value == 3
    assert result.paper.citation_style.value == "plain"

    sections = result.paper.sections.value
    assert [section.title.value for section in sections][:3] == [
        "Abstract",
        "Unsectioned Content",
        "Introduction",
    ]
    assert any(section.title.value == "Results" for section in sections)
    appendix_section = next(section for section in sections if section.title.value == "Extra Notes")
    assert appendix_section.is_appendix is True

    assert len(result.paper.references.value) == 3
    citation_keys = {citation.key for citation in result.paper.citations.value}
    assert {"smith2020", "jones2019", "lee2021"} <= citation_keys

    assert result.paper.word_count.value is not None
    assert result.paper.word_count.value > 0
    assert result.paper.abstract_word_count.value is not None
    assert result.paper.abstract_word_count.value > 0
    assert result.paper.footnote_word_count.value is not None
    assert result.paper.footnote_word_count.value > 0
    assert result.paper.appendix_word_count.value == appendix_section.word_count.value
    assert result.paper.word_count.value == (
        sum(section.word_count.value or 0 for section in sections)
        + sum(section.footnote_word_count.value or 0 for section in sections)
        + count_visible_words_in_fragment(result.paper.title.raw_segment)
        + count_visible_words_in_fragment(result.paper.authors.raw_segment)
    )


@pytest.mark.skipif(
    not RUN_REAL_LATEX_TESTS,
    reason="set PAPER_ANALYSIS_RUN_REAL_LATEX_TESTS=1 to run real Tectonic page-count tests",
)
@pytest.mark.skipif(
    not HAS_LATEX_DEPS,
    reason="requires tectonic and pypdf to be installed",
)
def test_parse_extracts_real_multi_page_count_from_fixture(parser, venue):
    project = load_project("long_paper", "references.bib", name="A Longer Paper")

    result = parser.parse("paper-long", project, venue)

    assert result.paper.page_count.confidence == 1.0
    assert result.paper.page_count.value is not None
    assert result.paper.page_count.value > 1
    assert not any(issue.source == "LatexCompiler" for issue in result.issues)
