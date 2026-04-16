"""
Shared fixtures for paper_converter unit tests.
"""
from __future__ import annotations

from pathlib import Path

import pytest

from backend.app.paper_analysis.models.citation import Citation
from backend.app.paper_analysis.models.enums import ProjectFileType, SectionType
from backend.app.paper_analysis.models.issues import ParseResult
from backend.app.paper_analysis.models.latex_object import LatexText
from backend.app.paper_analysis.models.metadata import PaperMetadata
from backend.app.paper_analysis.models.paper import Paper
from backend.app.paper_analysis.models.paper_format import PaperFormat
from backend.app.paper_analysis.models.parsed_field import ParsedField
from backend.app.paper_analysis.models.profiles import VenueProfile
from backend.app.paper_analysis.models.section import Section
from backend.app.paper_analysis.models.specs import FormatSpec, ReferenceSpec
from backend.app.paper_analysis.paper_converter.review_annotator import ReviewAnnotator
from backend.app.paper_analysis.paper_converter.similarity_checker import SimilarityChecker
from backend.app.paper_analysis.parser.paper_parser import PaperParser
from backend.app.paper_analysis.parser.project_loader import OverleafProjectLoader

FIXTURES = Path(__file__).parent.parent.parent / "fixtures"


# ------------------------------------------------------------------ instances

@pytest.fixture
def checker() -> SimilarityChecker:
    return SimilarityChecker()


@pytest.fixture
def annotator() -> ReviewAnnotator:
    return ReviewAnnotator()


# ------------------------------------------------------------------ venue

@pytest.fixture
def venue() -> VenueProfile:
    return VenueProfile(
        id="test",
        format_spec=FormatSpec(id="f", style_id="generic"),
        reference_spec=ReferenceSpec(id="r"),
    )


# ------------------------------------------------------------------ tex document fixtures

@pytest.fixture
def make_tex():
    """Factory: make_tex(preamble, body) → full .tex string."""
    def _make(preamble: str, body: str) -> str:
        return f"{preamble}\n\\begin{{document}}\n{body}\n\\end{{document}}\n"
    return _make


@pytest.fixture
def acm_tex(make_tex) -> str:
    return make_tex(
        "\\documentclass[sigconf]{acmart}\n\\usepackage{graphicx}\n\\usepackage{booktabs}",
        "This is the introduction paragraph.\n\nThis is the second paragraph.",
    )


@pytest.fixture
def ieee_tex(make_tex) -> str:
    return make_tex(
        "\\documentclass[conference]{IEEEtran}\n\\usepackage{graphicx}\n\\usepackage{cite}",
        "This is the introduction paragraph.\n\nThis is the second paragraph.",
    )


@pytest.fixture
def identical_tex(make_tex) -> str:
    return make_tex(
        "\\documentclass{article}\n\\usepackage{graphicx}",
        "Same body paragraph.\n\nAnother same paragraph.",
    )


@pytest.fixture
def simple_article_tex(make_tex) -> str:
    """A minimal single-paragraph article for edge case tests."""
    return make_tex(
        "\\documentclass{article}",
        "This is a simple article body.",
    )


# ------------------------------------------------------------------ Paper fixtures

@pytest.fixture
def minimal_parse_result(venue) -> ParseResult:
    result = OverleafProjectLoader().load(FIXTURES / "minimal_paper")
    assert result.success
    return PaperParser().parse("p1", result.project, venue)


@pytest.fixture
def minimal_paper(minimal_parse_result) -> Paper:
    return minimal_parse_result.paper


@pytest.fixture
def minimal_combined_tex(minimal_parse_result) -> str:
    return minimal_parse_result.combined_tex


@pytest.fixture
def multi_file_parse_result(venue) -> ParseResult:
    result = OverleafProjectLoader().load(FIXTURES / "multi_file_paper")
    assert result.success
    return PaperParser().parse("p1", result.project, venue)


# ------------------------------------------------------------------ Section / Paper builders

@pytest.fixture
def make_section_with_text():
    """Factory: make_section_with_text('text1', 'text2') → Section with LatexText body."""
    def _make(*texts: str) -> Section:
        nodes = [
            LatexText(start_line=i, end_line=i, raw_text=t, content=t)
            for i, t in enumerate(texts)
        ]
        return Section(
            id="s1",
            title=ParsedField(value="Test Section", confidence=1.0),
            type=SectionType.OTHER,
            body=ParsedField(value=nodes, confidence=1.0),
        )
    return _make


@pytest.fixture
def make_paper(make_section_with_text):
    """
    Factory: make_paper('word1 word2', 'more words') → minimal Paper with those words in sections.
    Each string becomes a separate section body.
    """
    def _make(*section_texts: str) -> Paper:
        sections = [make_section_with_text(text) for text in section_texts]
        return Paper(
            id="p1",
            source_project_name="test",
            metadata=PaperMetadata(
                page_count=ParsedField(value=1, confidence=1.0),
                front_matter_word_count=ParsedField(value=0, confidence=1.0),
                front_matter_footnote_word_count=ParsedField(value=0, confidence=1.0),
                body_word_count=ParsedField(value=10, confidence=1.0),
                body_footnote_word_count=ParsedField(value=0, confidence=1.0),
                abstract_word_count=ParsedField(value=0, confidence=1.0),
                abstract_footnote_word_count=ParsedField(value=0, confidence=1.0),
                references_word_count=ParsedField(value=0, confidence=1.0),
                references_footnote_word_count=ParsedField(value=0, confidence=1.0),
                appendix_word_count=ParsedField(value=0, confidence=1.0),
                appendix_footnote_word_count=ParsedField(value=0, confidence=1.0),
                footnote_word_count=ParsedField(value=0, confidence=1.0),
                word_count=ParsedField(value=10, confidence=1.0),
                citation_style=ParsedField(value=None, confidence=0.0),
            ),
            sections=ParsedField(value=sections, confidence=1.0),
            references=ParsedField(value=[], confidence=1.0),
            citations=ParsedField(value=[], confidence=1.0),
            tree=ParsedField(value=[], confidence=1.0),
            paper_format=PaperFormat(
                document_class=ParsedField(value=None, confidence=0.0),
                class_options=ParsedField(value=[], confidence=0.0),
                packages=ParsedField(value=[], confidence=0.0),
            ),
        )
    return _make
