"""
End-to-end integration tests for PaperParser.parse().
Exercises the full pipeline: build_tree → metadata → sections → references → citations.
"""
from pathlib import Path

import pytest

from backend.app.paper_analysis.models.enums import (
    ProjectFileType,
    ReferenceSource,
    ReferenceType,
    SectionType,
)
from backend.app.paper_analysis.models.profiles import VenueProfile
from backend.app.paper_analysis.models.project import OverleafProject, ProjectFile
from backend.app.paper_analysis.models.specs import FormatSpec, ReferenceSpec
from backend.app.paper_analysis.parser.paper_parser import PaperParser

FIXTURES = Path(__file__).parent.parent / "fixtures"


# ------------------------------------------------------------------ helpers

def make_venue() -> VenueProfile:
    return VenueProfile(
        id="test",
        format_spec=FormatSpec(id="f", style_id="generic"),
        reference_spec=ReferenceSpec(id="r", style_id="generic"),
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
