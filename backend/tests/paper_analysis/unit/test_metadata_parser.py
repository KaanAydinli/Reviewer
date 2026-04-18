from pathlib import Path

import pytest

from backend.app.paper_analysis.models.authors import PaperAuthor
from backend.app.paper_analysis.models.lab import LabMember, LabProfile
from backend.app.paper_analysis.models.latex_object import LatexObject
from backend.app.paper_analysis.parser.latex_parser import LatexParser
from backend.app.paper_analysis.parser.metadata_parser import MetadataParser

FIXTURES = Path(__file__).parent.parent / "fixtures"


# ------------------------------------------------------------------ helpers

def load(fixture: str) -> str:
    return (FIXTURES / fixture / "main.tex").read_text(encoding="utf-8")


def parse_fixture(fixture: str) -> list[LatexObject]:
    return LatexParser().parse(load(fixture))


@pytest.fixture
def parser() -> MetadataParser:
    return MetadataParser()


# ------------------------------------------------------------------ tests

def test_extracts_explicit_title_with_raw_segment(parser: MetadataParser) -> None:
    metadata, issues = parser.parse(parse_fixture("metadata_standard"))

    assert issues == []
    assert metadata.title.value == "Metadata Standard Paper"
    assert metadata.title.confidence == 1.0
    assert metadata.title.raw_segment == "Metadata Standard Paper"


def test_falls_back_to_project_name_when_title_missing(parser: MetadataParser) -> None:
    metadata, _ = parser.parse(
        parse_fixture("metadata_no_explicit_metadata"),
        project_name="Fallback Project Name",
    )

    assert metadata.title.value == "Fallback Project Name"
    assert metadata.title.confidence == 0.6
    assert metadata.title.raw_segment == "Fallback Project Name"


def test_returns_missing_title_when_no_title_and_no_project_name(parser: MetadataParser) -> None:
    metadata, _ = parser.parse(parse_fixture("metadata_no_explicit_metadata"))

    assert metadata.title.value is None
    assert metadata.title.confidence == 0.0
    assert metadata.title.raw_segment is None


def test_extracts_title_inside_document_environment(parser: MetadataParser) -> None:
    metadata, _ = parser.parse(parse_fixture("metadata_title_in_document"))

    assert metadata.title.value == "Late Title Inside Document"
    assert metadata.title.confidence == 1.0
    assert metadata.title.raw_segment == "Late Title Inside Document"


def test_uses_first_title_when_multiple_title_commands_exist(parser: MetadataParser) -> None:
    metadata, _ = parser.parse(parse_fixture("metadata_multiple_titles"))

    assert metadata.title.value == "Primary Title"
    assert metadata.title.confidence == 1.0
    assert metadata.title.raw_segment == "Primary Title"


def test_parses_standard_author_block_with_mixed_separators(parser: MetadataParser) -> None:
    metadata, _ = parser.parse(parse_fixture("metadata_standard"))

    authors = metadata.authors.value
    assert [(author.names, author.surname) for author in authors] == [
        (["Alice"], "Smith"),
        (["Demir"], "Kandemir"),
        (["Bob"], "Jones"),
    ]
    assert metadata.authors.confidence == 1.0
    assert metadata.authors.raw_segment == "Alice Smith, Demir Kandemir \\and Jones, Bob"


def test_parses_surname_first_author_as_single_person(parser: MetadataParser) -> None:
    metadata, _ = parser.parse(parse_fixture("metadata_surname_first"))

    assert metadata.authors.value == [PaperAuthor(names=["Demir"], surname="Kandemir")]
    assert metadata.authors.confidence == 1.0
    assert metadata.authors.raw_segment == "Kandemir, Demir"


def test_parses_standard_linebreak_separated_authors(parser: MetadataParser) -> None:
    metadata, _ = parser.parse(parse_fixture("metadata_standard_linebreak_authors"))

    assert metadata.authors.value == [
        PaperAuthor(names=["Alice"], surname="Smith"),
        PaperAuthor(names=["Bob"], surname="Jones"),
    ]
    assert metadata.authors.confidence == 1.0
    assert metadata.authors.raw_segment == r"Alice Smith\\Bob Jones"


def test_handles_empty_author_block_without_crashing(parser: MetadataParser) -> None:
    metadata, _ = parser.parse(parse_fixture("metadata_empty_author"))

    assert metadata.authors.value == []
    assert metadata.authors.confidence == 1.0
    assert metadata.authors.raw_segment == ""


def test_parses_acm_authors_with_affiliation_and_email(parser: MetadataParser) -> None:
    metadata, _ = parser.parse(parse_fixture("acm_style"))

    authors = metadata.authors.value
    assert [(author.names, author.surname) for author in authors] == [
        (["Alice"], "Smith"),
        (["Bob"], "Jones"),
    ]
    assert [author.affiliation for author in authors] == [
        "University of Example",
        "Institute of Technology",
    ]
    assert [author.email for author in authors] == [
        "alice@example.edu",
        "bob@tech.edu",
    ]
    assert metadata.authors.confidence == 0.9
    assert "University of Example" in (metadata.authors.raw_segment or "")
    assert "bob@tech.edu" in (metadata.authors.raw_segment or "")


def test_parses_partial_acm_author_sequences_without_crashing(parser: MetadataParser) -> None:
    metadata, _ = parser.parse(parse_fixture("metadata_acm_partial"))

    authors = metadata.authors.value
    assert [(author.names, author.surname) for author in authors] == [
        (["Alice"], "Smith"),
        (["Bob"], "Jones"),
    ]
    assert [author.affiliation for author in authors] == [
        "University of Example",
        "",
    ]
    assert [author.email for author in authors] == ["", ""]
    assert metadata.authors.confidence == 0.9


def test_uses_raw_acm_affiliation_when_no_institution_command(parser: MetadataParser) -> None:
    metadata, _ = parser.parse(parse_fixture("metadata_acm_raw_affiliation"))

    assert metadata.authors.value == [
        PaperAuthor(
            names=["Alice"],
            surname="Smith",
            affiliation="Independent Researcher, Example City",
            email="alice@example.edu",
        )
    ]
    assert metadata.authors.confidence == 0.9
    assert "Independent Researcher, Example City" in (metadata.authors.raw_segment or "")


def test_parses_ieee_authors_with_block_affiliations(parser: MetadataParser) -> None:
    metadata, _ = parser.parse(parse_fixture("metadata_ieee"))

    authors = metadata.authors.value
    assert [(author.names, author.surname) for author in authors] == [
        (["Alice"], "Smith"),
        (["Demir"], "Kandemir"),
        (["Bob"], "Jones"),
    ]
    assert [author.affiliation for author in authors] == [
        "Department of Computer Science\\\\Example University",
        "Department of Computer Science\\\\Example University",
        "Institute of Technology",
    ]
    assert metadata.authors.confidence == 0.9
    assert "IEEEauthorblockN" in (metadata.authors.raw_segment or "")
    assert "Institute of Technology" in (metadata.authors.raw_segment or "")


def test_detects_lab_authors_case_insensitively_as_fallback(parser: MetadataParser) -> None:
    lab_profile = LabProfile(
        id="lab-1",
        name="Test Lab",
        members=[LabMember(surname="Kandemir", names=["Demir"])],
    )

    metadata, _ = parser.parse(
        parse_fixture("metadata_no_explicit_metadata"),
        project_name="Fallback Project Name",
        lab_profile=lab_profile,
    )

    assert metadata.authors.value == [PaperAuthor(surname="Kandemir")]
    assert metadata.authors.confidence == 0.4
    assert "kandemir" in (metadata.authors.raw_segment or "").lower()


def test_lab_fallback_keeps_duplicate_surname_members_when_names_match(parser: MetadataParser) -> None:
    lab_profile = LabProfile(
        id="lab-1",
        name="Test Lab",
        members=[
            LabMember(surname="Kandemir", names=["Demir"]),
            LabMember(surname="Kandemir", names=["Ayse"]),
        ],
    )

    metadata, _ = parser.parse(
        parse_fixture("metadata_lab_duplicate_surname_names"),
        lab_profile=lab_profile,
    )

    assert metadata.authors.value == [
        PaperAuthor(names=["Demir"], surname="Kandemir"),
        PaperAuthor(names=["Ayse"], surname="Kandemir"),
    ]
    assert metadata.authors.confidence == 0.4


def test_lab_fallback_keeps_one_author_for_surname_only_match(parser: MetadataParser) -> None:
    lab_profile = LabProfile(
        id="lab-1",
        name="Test Lab",
        members=[
            LabMember(surname="Kandemir", names=["Demir"]),
            LabMember(surname="Kandemir", names=["Ayse"]),
        ],
    )

    metadata, _ = parser.parse(
        parse_fixture("metadata_lab_duplicate_surname_only"),
        lab_profile=lab_profile,
    )

    assert metadata.authors.value == [PaperAuthor(surname="Kandemir")]
    assert metadata.authors.confidence == 0.4


# ------------------------------------------------------------------ citation style

def test_detects_bibliographystyle_with_full_confidence(parser: MetadataParser) -> None:
    metadata, _ = parser.parse(parse_fixture("citation_style_bibliographystyle"))
    assert metadata.citation_style.value == "ieeetr"
    assert metadata.citation_style.confidence == 1.0


def test_detects_biblatex_style_option(parser: MetadataParser) -> None:
    metadata, _ = parser.parse(parse_fixture("citation_style_biblatex_with_style"))
    assert metadata.citation_style.value == "authoryear"
    assert metadata.citation_style.confidence == 0.9


def test_detects_biblatex_without_style_option(parser: MetadataParser) -> None:
    metadata, _ = parser.parse(parse_fixture("citation_style_biblatex_no_style"))
    assert metadata.citation_style.value == "biblatex"
    assert metadata.citation_style.confidence == 0.7


def test_detects_natbib_package(parser: MetadataParser) -> None:
    metadata, _ = parser.parse(parse_fixture("citation_style_natbib"))
    assert metadata.citation_style.value == "natbib"
    assert metadata.citation_style.confidence == 0.7


def test_detects_ieeetran_documentclass(parser: MetadataParser) -> None:
    metadata, _ = parser.parse(parse_fixture("citation_style_ieeetran"))
    assert metadata.citation_style.value == "ieee"
    assert metadata.citation_style.confidence == 0.6


def test_detects_acmart_documentclass(parser: MetadataParser) -> None:
    metadata, _ = parser.parse(parse_fixture("citation_style_acmart"))
    assert metadata.citation_style.value == "acm"
    assert metadata.citation_style.confidence == 0.6


def test_bibliographystyle_takes_priority_over_documentclass(parser: MetadataParser) -> None:
    # IEEEtran class but explicit \bibliographystyle{plain} — explicit wins
    nodes = LatexParser().parse(r"""
\documentclass{IEEEtran}
\begin{document}
\bibliographystyle{plain}
\end{document}
""")
    metadata, _ = parser.parse(nodes)
    assert metadata.citation_style.value == "plain"
    assert metadata.citation_style.confidence == 1.0


def test_returns_no_citation_style_when_none_detected(parser: MetadataParser) -> None:
    metadata, _ = parser.parse(parse_fixture("metadata_no_explicit_metadata"))
    assert metadata.citation_style.value is None
    assert metadata.citation_style.confidence == 0.0


# ------------------------------------------------------------------ lab fallback

def test_does_not_use_lab_fallback_when_explicit_authors_exist(parser: MetadataParser) -> None:
    lab_profile = LabProfile(
        id="lab-1",
        name="Test Lab",
        members=[LabMember(surname="Kandemir", names=["Demir"])],
    )

    metadata, _ = parser.parse(
        parse_fixture("metadata_explicit_authors_with_lab_text"),
        lab_profile=lab_profile,
    )

    assert metadata.authors.value == [PaperAuthor(names=["Alice"], surname="Smith")]
    assert metadata.authors.confidence == 1.0
    assert "kandemir" not in metadata.authors.value[0].surname.lower()
