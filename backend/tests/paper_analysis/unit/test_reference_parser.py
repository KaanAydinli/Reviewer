from pathlib import Path

import pytest

from backend.app.paper_analysis.models.enums import (
    ProjectFileType,
    ReferenceSource,
    ReferenceType,
    Severity,
)
from backend.app.paper_analysis.models.latex_object import LatexObject
from backend.app.paper_analysis.models.project import OverleafProject, ProjectFile
from backend.app.paper_analysis.parser.latex_parser import LatexParser
from backend.app.paper_analysis.parser.reference_parser import ReferenceParser

FIXTURES = Path(__file__).parent.parent / "fixtures"


# ------------------------------------------------------------------ helpers

def make_project(fixture: str, bib_name: str | None = None) -> OverleafProject:
    fixture_dir = FIXTURES / fixture
    main_tex = (fixture_dir / "main.tex").read_text(encoding="utf-8")
    main_file = ProjectFile(
        name="main.tex", path="main.tex", content=main_tex, type=ProjectFileType.MAIN_TEX
    )
    project_files = []
    if bib_name:
        bib_content = (fixture_dir / bib_name).read_text(encoding="utf-8")
        project_files.append(ProjectFile(
            name=bib_name, path=bib_name, content=bib_content, type=ProjectFileType.BIB
        ))
    return OverleafProject(main_tex_file=main_file, project_files=project_files)


def parse_nodes(fixture: str) -> list[LatexObject]:
    content = (FIXTURES / fixture / "main.tex").read_text(encoding="utf-8")
    return LatexParser().parse(content)


@pytest.fixture
def parser() -> ReferenceParser:
    return ReferenceParser()


# ------------------------------------------------------------------ .bib format

def test_parses_bib_file_entry_count(parser):
    project = make_project("minimal_paper", "references.bib")
    refs, issues = parser.parse(parse_nodes("minimal_paper"), project)

    assert issues == []
    assert len(refs) == 2


def test_bib_reference_has_correct_citation_keys(parser):
    project = make_project("minimal_paper", "references.bib")
    refs, _ = parser.parse(parse_nodes("minimal_paper"), project)

    keys = {r.citation_key for r in refs}
    assert keys == {"smith2020", "jones2019"}


def test_bib_reference_infers_journal_type(parser):
    project = make_project("minimal_paper", "references.bib")
    refs, _ = parser.parse(parse_nodes("minimal_paper"), project)

    smith = next(r for r in refs if r.citation_key == "smith2020")
    assert smith.type == ReferenceType.JOURNAL


def test_bib_reference_infers_conference_type(parser):
    project = make_project("minimal_paper", "references.bib")
    refs, _ = parser.parse(parse_nodes("minimal_paper"), project)

    jones = next(r for r in refs if r.citation_key == "jones2019")
    assert jones.type == ReferenceType.CONFERENCE


def test_bib_reference_extracts_title(parser):
    project = make_project("minimal_paper", "references.bib")
    refs, _ = parser.parse(parse_nodes("minimal_paper"), project)

    smith = next(r for r in refs if r.citation_key == "smith2020")
    assert smith.title.value == "A Study on Something Important"
    assert smith.title.confidence == 1.0


def test_bib_reference_extracts_year(parser):
    project = make_project("minimal_paper", "references.bib")
    refs, _ = parser.parse(parse_nodes("minimal_paper"), project)

    smith = next(r for r in refs if r.citation_key == "smith2020")
    assert smith.year.value == 2020
    assert smith.year.confidence == 1.0


def test_bib_reference_extracts_doi(parser):
    project = make_project("minimal_paper", "references.bib")
    refs, _ = parser.parse(parse_nodes("minimal_paper"), project)

    smith = next(r for r in refs if r.citation_key == "smith2020")
    assert smith.doi.value == "10.1000/xyz123"


def test_bib_reference_extracts_venue_from_journal(parser):
    project = make_project("minimal_paper", "references.bib")
    refs, _ = parser.parse(parse_nodes("minimal_paper"), project)

    smith = next(r for r in refs if r.citation_key == "smith2020")
    assert smith.venue.value == "Journal of Important Studies"


def test_bib_reference_extracts_venue_from_booktitle(parser):
    project = make_project("minimal_paper", "references.bib")
    refs, _ = parser.parse(parse_nodes("minimal_paper"), project)

    jones = next(r for r in refs if r.citation_key == "jones2019")
    assert jones.venue.value == "Proceedings of Some Conference"


def test_bib_reference_has_bib_item_populated(parser):
    project = make_project("minimal_paper", "references.bib")
    refs, _ = parser.parse(parse_nodes("minimal_paper"), project)

    smith = next(r for r in refs if r.citation_key == "smith2020")
    assert smith.bib_item is not None
    assert smith.bib_item.entry_type == "article"
    assert smith.bib_item.citation_key == "smith2020"
    assert "doi" in smith.bib_item.fields


def test_bib_reference_source_is_bib_file(parser):
    project = make_project("minimal_paper", "references.bib")
    refs, _ = parser.parse(parse_nodes("minimal_paper"), project)

    assert all(r.source == ReferenceSource.BIB_FILE for r in refs)


def test_bib_skips_comment_entries(parser):
    project = make_project("malformed_bib", "references.bib")
    refs, _ = parser.parse(parse_nodes("malformed_bib"), project)

    keys = [r.citation_key for r in refs]
    assert all(k != "" for k in keys)


def test_bib_parses_entry_with_missing_author_field(parser):
    project = make_project("malformed_bib", "references.bib")
    refs, _ = parser.parse(parse_nodes("malformed_bib"), project)

    missing_author = next(r for r in refs if r.citation_key == "missing_author")
    assert missing_author.authors.value == []
    assert missing_author.title.value == "A Paper With No Author"


def test_bib_parses_entry_with_missing_year_field(parser):
    project = make_project("malformed_bib", "references.bib")
    refs, _ = parser.parse(parse_nodes("malformed_bib"), project)

    missing_year = next(r for r in refs if r.citation_key == "missing_year")
    assert missing_year.year.value is None
    assert missing_year.year.confidence == 0.0


def test_bib_parses_duplicate_keys_as_separate_entries(parser):
    project = make_project("malformed_bib", "references.bib")
    refs, _ = parser.parse(parse_nodes("malformed_bib"), project)

    duplicates = [r for r in refs if r.citation_key == "duplicate_key"]
    assert len(duplicates) == 2


# ------------------------------------------------------------------ \\bibitem format

def test_bibitem_entry_count(parser):
    project = make_project("inline_references")
    refs, issues = parser.parse(parse_nodes("inline_references"), project)

    assert len(refs) == 4


def test_bibitem_reference_has_correct_keys(parser):
    project = make_project("inline_references")
    refs, _ = parser.parse(parse_nodes("inline_references"), project)

    keys = {r.citation_key for r in refs}
    assert keys == {"smith2020", "jones2019", "brown2021", "ieee2018"}


def test_bibitem_source_is_bibitem(parser):
    project = make_project("inline_references")
    refs, _ = parser.parse(parse_nodes("inline_references"), project)

    assert all(r.source == ReferenceSource.BIBITEM for r in refs)


def test_bibitem_bib_item_is_none(parser):
    project = make_project("inline_references")
    refs, _ = parser.parse(parse_nodes("inline_references"), project)

    assert all(r.bib_item is None for r in refs)


def test_bibitem_raw_text_contains_content(parser):
    project = make_project("inline_references")
    refs, _ = parser.parse(parse_nodes("inline_references"), project)

    smith = next(r for r in refs if r.citation_key == "smith2020")
    assert smith.raw_text is not None
    assert len(smith.raw_text) > 0


# ------------------------------------------------------------------ no references

def test_emits_warning_when_no_references_found(parser):
    project = make_project("missing_bibliography")
    nodes = parse_nodes("missing_bibliography")
    refs, issues = parser.parse(nodes, project)

    assert refs == []
    assert any(i.severity == Severity.WARNING for i in issues)
    assert any("no references" in i.message.lower() for i in issues)


def test_raw_inline_references_without_bibitem_are_not_parsed_as_structured_entries(parser):
    project = make_project("raw_inline_references")
    refs, issues = parser.parse(parse_nodes("raw_inline_references"), project)

    assert refs == []
    assert any(i.severity == Severity.WARNING for i in issues)
    assert any("no references" in i.message.lower() for i in issues)
