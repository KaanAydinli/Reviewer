from pathlib import Path

import pytest

from backend.app.paper_analysis.models.enums import ProjectFileType, ReferenceSource, ReferenceType
from backend.app.paper_analysis.models.latex_object import LatexObject
from backend.app.paper_analysis.models.project import OverleafProject, ProjectFile
from backend.app.paper_analysis.parser.latex_parser import LatexParser
from backend.app.paper_analysis.parser.reference_parser import ReferenceParser

FIXTURES = Path(__file__).parent.parent / "fixtures"


# ------------------------------------------------------------------ helpers

def make_project(fixture: str, *bib_names: str) -> OverleafProject:
    fixture_dir = FIXTURES / fixture
    main_tex = (fixture_dir / "main.tex").read_text(encoding="utf-8")
    main_file = ProjectFile(
        name="main.tex", path="main.tex", content=main_tex, type=ProjectFileType.MAIN_TEX
    )
    project_files = [
        ProjectFile(
            name=bib,
            path=bib,
            content=(fixture_dir / bib).read_text(encoding="utf-8"),
            type=ProjectFileType.BIB,
        )
        for bib in bib_names
    ]
    return OverleafProject(main_tex_file=main_file, project_files=project_files)


def parse_nodes(fixture: str) -> list[LatexObject]:
    content = (FIXTURES / fixture / "main.tex").read_text(encoding="utf-8")
    return LatexParser().parse(content)


@pytest.fixture
def parser() -> ReferenceParser:
    return ReferenceParser()


# ------------------------------------------------------------------ nested braces in values

def test_nested_braces_in_title_are_stripped(parser):
    project = make_project("bib_nested_braces", "references.bib")
    refs, _ = parser.parse(parse_nodes("bib_nested_braces"), project)

    deep = next(r for r in refs if r.citation_key == "deep2021")
    # inner braces {} stripped, text preserved
    assert "Deep" in deep.title.value
    assert "Neural" in deep.title.value
    assert "{" not in deep.title.value


def test_nested_braces_in_venue_are_stripped(parser):
    project = make_project("bib_nested_braces", "references.bib")
    refs, _ = parser.parse(parse_nodes("bib_nested_braces"), project)

    deep = next(r for r in refs if r.citation_key == "deep2021")
    assert "AI" in deep.venue.value
    assert "{" not in deep.venue.value


def test_bare_number_year_is_parsed(parser):
    project = make_project("bib_nested_braces", "references.bib")
    refs, _ = parser.parse(parse_nodes("bib_nested_braces"), project)

    deep = next(r for r in refs if r.citation_key == "deep2021")
    assert deep.year.value == 2021


def test_empty_author_field_produces_empty_list(parser):
    project = make_project("bib_nested_braces", "references.bib")
    refs, _ = parser.parse(parse_nodes("bib_nested_braces"), project)

    empty = next(r for r in refs if r.citation_key == "empty_author2019")
    assert empty.authors.value == []
    assert empty.title.value == "Paper With Empty Author Field"


# ------------------------------------------------------------------ compound author surnames

def test_compound_surname_parsed_correctly(parser):
    project = make_project("bib_compound_authors", "references.bib")
    refs, _ = parser.parse(parse_nodes("bib_compound_authors"), project)

    compound = next(r for r in refs if r.citation_key == "compound2022")
    surnames = [a.surname for a in compound.authors.value]
    assert "van der Berg" in surnames
    assert "de la Cruz" in surnames
    assert "Smith" in surnames


def test_five_authors_all_parsed(parser):
    project = make_project("bib_compound_authors", "references.bib")
    refs, _ = parser.parse(parse_nodes("bib_compound_authors"), project)

    many = next(r for r in refs if r.citation_key == "many_authors2021")
    assert len(many.authors.value) == 5


# ------------------------------------------------------------------ multi-file bib

def test_multi_file_bib_merges_all_references(parser):
    project = make_project("bib_multi_file", "refs_a.bib", "refs_b.bib")
    refs, _ = parser.parse(parse_nodes("bib_multi_file"), project)

    keys = {r.citation_key for r in refs}
    assert "alpha2020" in keys
    assert "beta2021" in keys
    assert len(refs) == 2


def test_multi_file_both_sources_are_bib_file(parser):
    project = make_project("bib_multi_file", "refs_a.bib", "refs_b.bib")
    refs, _ = parser.parse(parse_nodes("bib_multi_file"), project)

    assert all(r.source == ReferenceSource.BIB_FILE for r in refs)


# ------------------------------------------------------------------ thesis and website types

def test_phdthesis_infers_thesis_type(parser):
    project = make_project("bib_thesis_website", "references.bib")
    refs, _ = parser.parse(parse_nodes("bib_thesis_website"), project)

    thesis = next(r for r in refs if r.citation_key == "doe2020")
    assert thesis.type == ReferenceType.THESIS


def test_mastersthesis_infers_thesis_type(parser):
    project = make_project("bib_thesis_website", "references.bib")
    refs, _ = parser.parse(parse_nodes("bib_thesis_website"), project)

    thesis = next(r for r in refs if r.citation_key == "bob2018")
    assert thesis.type == ReferenceType.THESIS


def test_online_entry_infers_website_type(parser):
    project = make_project("bib_thesis_website", "references.bib")
    refs, _ = parser.parse(parse_nodes("bib_thesis_website"), project)

    online = next(r for r in refs if r.citation_key == "blog2022")
    assert online.type == ReferenceType.WEBSITE


def test_misc_entry_raw_fields_preserved_in_bib_item(parser):
    project = make_project("bib_thesis_website", "references.bib")
    refs, _ = parser.parse(parse_nodes("bib_thesis_website"), project)

    website = next(r for r in refs if r.citation_key == "website2023")
    assert website.bib_item is not None
    assert "url" in website.bib_item.fields
    assert "note" in website.bib_item.fields


# ------------------------------------------------------------------ \\bibitem with optional label

def test_bibitem_optional_label_does_not_become_citation_key(parser):
    project = make_project("bibitem_optional_label")
    refs, _ = parser.parse(parse_nodes("bibitem_optional_label"), project)

    keys = {r.citation_key for r in refs}
    assert "smith2020" in keys
    assert "jones2019" in keys
    # the optional label [Smith et al., 2020] must NOT be used as the key
    assert "Smith et al., 2020" not in keys


def test_bibitem_optional_label_entry_count(parser):
    project = make_project("bibitem_optional_label")
    refs, _ = parser.parse(parse_nodes("bibitem_optional_label"), project)

    assert len(refs) == 2


# ------------------------------------------------------------------ quoted and fallback .bib fields

def test_quoted_bib_fields_are_parsed(parser):
    project = make_project("bib_edge_fields", "references.bib")
    refs, _ = parser.parse(parse_nodes("bib_edge_fields"), project)

    edge = next(r for r in refs if r.citation_key == "edge2024")
    assert edge.title.value == "Quoted Title With Comma, and Symbols"
    assert edge.venue.value == "Transactions on Edge Cases"
    assert edge.year.value == 2024
    assert edge.doi.value == "10.4242/edge.2024.1"


def test_pages_field_is_preserved_from_bib_file(parser):
    project = make_project("bib_edge_fields", "references.bib")
    refs, _ = parser.parse(parse_nodes("bib_edge_fields"), project)

    edge = next(r for r in refs if r.citation_key == "edge2024")
    assert edge.pages.value == "10--20"


def test_publisher_falls_back_to_venue_when_journal_is_missing(parser):
    project = make_project("bib_edge_fields", "references.bib")
    refs, _ = parser.parse(parse_nodes("bib_edge_fields"), project)

    book = next(r for r in refs if r.citation_key == "publisher2023")
    assert book.type == ReferenceType.BOOK
    assert book.venue.value == "Edge Press"
