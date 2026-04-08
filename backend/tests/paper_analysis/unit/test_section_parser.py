from pathlib import Path

import pytest

from backend.app.paper_analysis.models.enums import SectionType
from backend.app.paper_analysis.models.latex_object import LatexObject
from backend.app.paper_analysis.models.profiles import VenueProfile
from backend.app.paper_analysis.models.specs import FormatSpec, ReferenceSpec
from backend.app.paper_analysis.parser.latex_parser import LatexParser
from backend.app.paper_analysis.parser.section_parser import SectionParser

FIXTURES = Path(__file__).parent.parent / "fixtures"


# ------------------------------------------------------------------ helpers

def load(fixture: str) -> str:
    return (FIXTURES / fixture / "main.tex").read_text(encoding="utf-8")


def parse_fixture(fixture: str) -> list[LatexObject]:
    return LatexParser().parse(load(fixture))


def make_venue_profile() -> VenueProfile:
    return VenueProfile(
        id="test",
        format_spec=FormatSpec(id="f", style_id="generic"),
        reference_spec=ReferenceSpec(id="r", style_id="generic"),
    )


@pytest.fixture
def parser() -> SectionParser:
    return SectionParser()


@pytest.fixture
def venue() -> VenueProfile:
    return make_venue_profile()


# ------------------------------------------------------------------ abstract detection

def test_begin_abstract_produces_abstract_section(parser, venue):
    sections, issues = parser.parse(parse_fixture("section_begin_abstract"), venue)

    abstract = sections[0]
    assert abstract.type == SectionType.ABSTRACT
    assert abstract.title.value == "Abstract"
    assert abstract.level == 1
    assert abstract.order == 0


def test_section_abstract_heading_also_produces_abstract_type(parser, venue):
    # \section{Abstract} via _infer_type keyword matching
    nodes = LatexParser().parse(r"""
\begin{document}
\section{Abstract}
Some abstract text.
\end{document}
""")
    sections, _ = parser.parse(nodes, venue)
    assert sections[0].type == SectionType.ABSTRACT


# ------------------------------------------------------------------ section type inference

def test_introduction_section_type(parser, venue):
    sections, _ = parser.parse(parse_fixture("section_begin_abstract"), venue)
    intro = next(s for s in sections if "Introduction" in s.title.value)
    assert intro.type == SectionType.INTRODUCTION


def test_references_section_type(parser, venue):
    sections, _ = parser.parse(parse_fixture("section_begin_abstract"), venue)
    refs = next(s for s in sections if "References" in s.title.value)
    assert refs.type == SectionType.REFERENCES


def test_other_section_type(parser, venue):
    sections, _ = parser.parse(parse_fixture("section_begin_abstract"), venue)
    methods = next(s for s in sections if "Methods" in s.title.value)
    assert methods.type == SectionType.OTHER


# ------------------------------------------------------------------ order and count

def test_sections_are_in_order(parser, venue):
    sections, _ = parser.parse(parse_fixture("section_begin_abstract"), venue)
    orders = [s.order for s in sections]
    assert orders == list(range(len(sections)))


def test_section_count_includes_abstract_and_starred(parser, venue):
    sections, _ = parser.parse(parse_fixture("section_begin_abstract"), venue)
    # abstract + Introduction + Methods + Acknowledgements* + References = 5
    assert len(sections) == 5


# ------------------------------------------------------------------ levels

def test_subsection_has_level_2(parser, venue):
    sections, _ = parser.parse(parse_fixture("section_hierarchy"), venue)
    subsections = [s for s in sections if s.title.value == "Background"]
    assert len(subsections) == 1
    assert subsections[0].level == 2


def test_subsubsection_has_level_3(parser, venue):
    sections, _ = parser.parse(parse_fixture("section_hierarchy"), venue)
    subsubsections = [s for s in sections if s.title.value == "Details"]
    assert len(subsubsections) == 1
    assert subsubsections[0].level == 3


def test_starred_section_has_level_1(parser, venue):
    sections, _ = parser.parse(parse_fixture("section_begin_abstract"), venue)
    ack = next(s for s in sections if "Acknowledgements" in s.title.value)
    assert ack.level == 1


# ------------------------------------------------------------------ body nodes

def test_section_body_contains_nodes_until_next_heading(parser, venue):
    sections, _ = parser.parse(parse_fixture("section_hierarchy"), venue)
    intro = next(s for s in sections if s.title.value == "Introduction")
    # body should have content nodes but NOT the \subsection command itself
    body_titles = [
        n.args[0] for n in intro.body.value
        if hasattr(n, "name") and n.name in ("section", "subsection", "subsubsection")
    ]
    assert body_titles == []


def test_section_word_count_includes_title_and_visible_body_text(parser, venue):
    nodes = LatexParser().parse(r"""
\begin{document}
\section{Introduction}
Visible words here and \textbf{bold text} but not \cite{smith2020}.
\end{document}
""")
    sections, _ = parser.parse(nodes, venue)

    assert sections[0].word_count.value == 9


def test_section_word_count_excludes_footnotes_when_venue_policy_disables_them(parser):
    venue = VenueProfile(
        id="test",
        format_spec=FormatSpec(
            id="f",
            style_id="generic",
            include_footnotes_in_word_count=False,
        ),
        reference_spec=ReferenceSpec(id="r", style_id="generic"),
    )
    nodes = LatexParser().parse(r"""
\begin{document}
\section{Introduction}
Visible words\footnote{Hidden footnote words}.
\end{document}
""")

    sections, _ = parser.parse(nodes, venue)

    assert sections[0].word_count.value == 3


# ------------------------------------------------------------------ section in figure ignored

def test_section_inside_figure_is_not_detected(parser, venue):
    sections, _ = parser.parse(parse_fixture("section_in_figure"), venue)
    titles = [s.title.value for s in sections]
    assert "This should not be detected" not in titles
    assert "Introduction" in titles
    assert "Conclusion" in titles
    assert len(sections) == 2


def test_leading_unsectioned_content_becomes_level_zero_section(parser, venue):
    sections, _ = parser.parse(parse_fixture("section_leading_unsectioned"), venue)

    first = sections[0]
    assert first.title.value == "Unsectioned Content"
    assert first.level == 0
    assert first.type == SectionType.OTHER
    assert first.order == 0
    assert first.word_count.value is not None
    assert first.word_count.value > 0

    titles = [section.title.value for section in sections]
    assert titles[1:] == ["Introduction", "Conclusion"]


def test_sections_after_appendix_are_marked_as_appendix(parser, venue):
    sections, _ = parser.parse(parse_fixture("section_appendix"), venue)

    intro = next(section for section in sections if section.title.value == "Introduction")
    proofs = next(section for section in sections if section.title.value == "Proofs")
    results = next(section for section in sections if section.title.value == "Extra Results")

    assert intro.is_appendix is False
    assert proofs.is_appendix is True
    assert results.is_appendix is True
