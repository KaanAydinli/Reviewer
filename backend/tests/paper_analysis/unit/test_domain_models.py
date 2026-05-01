import pytest

from backend.app.paper_analysis.models.authors import Author, PaperAuthor, ReferenceAuthor
from backend.app.paper_analysis.models.enums import ReferenceType, SectionType, WordCountTarget
from backend.app.paper_analysis.models.latex_object import LatexText
from backend.app.paper_analysis.models.metadata import PaperMetadata
from backend.app.paper_analysis.models.paper import Paper
from backend.app.paper_analysis.models.parsed_field import ParsedField
from backend.app.paper_analysis.models.profiles import VenueProfile
from backend.app.paper_analysis.models.reference import Reference
from backend.app.paper_analysis.models.section import Section
from backend.app.paper_analysis.models.specs import FormatSpec, ReferenceSpec


def test_parsed_field_accepts_valid_confidence() -> None:
    field = ParsedField(value="hello", confidence=0.75, raw_segment="hello")
    assert field.value == "hello"
    assert field.confidence == 0.75
    assert field.raw_segment == "hello"


def test_parsed_field_rejects_invalid_confidence() -> None:
    with pytest.raises(ValueError):
        ParsedField(value="bad", confidence=1.5)

    with pytest.raises(ValueError):
        ParsedField(value="bad", confidence=-0.1)


def test_author_cannot_be_instantiated_directly() -> None:
    with pytest.raises(TypeError):
        Author(names=["Base"], surname="Author")


def test_paper_model_construction() -> None:
    paper_author = PaperAuthor(names=["Demir"], surname="Example")
    reference_author = ReferenceAuthor(names=["John"], surname="Smith")

    section = Section(
        title=ParsedField(value="Abstract", confidence=0.95, raw_segment="Abstract"),
        type=SectionType.ABSTRACT,
        content=ParsedField(
            value="This is the abstract.",
            confidence=0.90,
            raw_segment="This is the abstract.",
        ),
        body=ParsedField(
            value=[LatexText(start_line=1, end_line=1, raw_text="This is the abstract.", content="This is the abstract.")],
            confidence=0.90,
            raw_segment="This is the abstract.",
        ),
        order=1,
    )

    reference = Reference(
        raw_text="Smith, J. Test reference. 2024.",
        authors=ParsedField(
            value=[reference_author],
            confidence=0.85,
            raw_segment="Smith, J.",
        ),
        title=ParsedField(
            value="Test reference",
            confidence=0.80,
            raw_segment="Test reference",
        ),
        year=ParsedField(value=2024, confidence=0.95, raw_segment="2024"),
        venue=ParsedField(
            value="Test Venue",
            confidence=0.70,
            raw_segment="Test Venue",
        ),
        pages=ParsedField(value="1-10", confidence=0.60, raw_segment="1-10"),
        doi=ParsedField(value=None, confidence=0.0, raw_segment=None),
        citation_key="smith2024",
        type=ReferenceType.JOURNAL,
    )

    metadata = PaperMetadata(
        title=ParsedField(
            value="Test Paper",
            confidence=0.98,
            raw_segment=r"\title{Test Paper}",
        ),
        authors=ParsedField(
            value=[paper_author],
            confidence=0.90,
            raw_segment="Demir Example",
        ),
        page_count=ParsedField(value=5, confidence=1.0, raw_segment="5"),
        front_matter_word_count=ParsedField(value=34, confidence=1.0, raw_segment="34"),
        front_matter_footnote_word_count=ParsedField(value=2, confidence=1.0, raw_segment="2"),
        body_word_count=ParsedField(value=1000, confidence=1.0, raw_segment="1000"),
        body_footnote_word_count=ParsedField(value=10, confidence=1.0, raw_segment="10"),
        word_count=ParsedField(value=1234, confidence=1.0, raw_segment="1234"),
        abstract_word_count=ParsedField(value=120, confidence=1.0, raw_segment="120"),
        abstract_footnote_word_count=ParsedField(value=4, confidence=1.0, raw_segment="4"),
        references_word_count=ParsedField(value=0, confidence=1.0, raw_segment="0"),
        references_footnote_word_count=ParsedField(value=0, confidence=1.0, raw_segment="0"),
        appendix_word_count=ParsedField(value=80, confidence=1.0, raw_segment="80"),
        appendix_footnote_word_count=ParsedField(value=6, confidence=1.0, raw_segment="6"),
        footnote_word_count=ParsedField(value=22, confidence=1.0, raw_segment="22"),
    )

    paper = Paper(
        metadata=metadata,
        sections=ParsedField(
            value=[section],
            confidence=0.90,
            raw_segment="Abstract section",
        ),
        references=ParsedField(
            value=[reference],
            confidence=0.85,
            raw_segment="References section",
        ),
        citations=ParsedField(value=[], confidence=0.0, raw_segment=None),
        tree=ParsedField(
            value=[
                LatexText(start_line=1, end_line=1, raw_text="Test Paper", content="Test Paper"),
                LatexText(start_line=2, end_line=2, raw_text="Abstract", content="Abstract"),
                LatexText(start_line=3, end_line=3, raw_text="This is the abstract.", content="This is the abstract."),
            ],
            confidence=0.80,
            raw_segment="full content",
        ),
    )

    assert paper.title.value == "Test Paper"
    assert paper.authors.value[0].surname == "Example"
    assert paper.sections.value[0].type == SectionType.ABSTRACT
    assert paper.references.value[0].type == ReferenceType.JOURNAL
    assert paper.page_count.value == 5
    assert paper.front_matter_word_count.value == 34
    assert paper.footnote_word_count.value == 22
    assert paper.body_word_count.value == 1000
    assert paper.word_count.value == 1234
    assert paper.abstract_word_count.value == 120
    assert paper.references_word_count.value == 0
    assert paper.appendix_word_count.value == 80


def test_paper_has_section_returns_true_when_section_exists() -> None:
    section = Section(
        title=ParsedField(value="Abstract", confidence=0.95, raw_segment="Abstract"),
        type=SectionType.ABSTRACT,
        content=ParsedField(value="Body", confidence=0.80, raw_segment="Body"),
        body=ParsedField(value=[LatexText(start_line=1, end_line=1, raw_text="Body", content="Body")], confidence=0.80, raw_segment="Body"),
        order=1,
    )

    paper = Paper(
        sections=ParsedField(value=[section], confidence=0.90, raw_segment="Abstract")
    )

    assert paper.has_section(SectionType.ABSTRACT) is True


def test_get_section_by_type_returns_matching_section() -> None:
    abstract_section = Section(
        title=ParsedField(value="Abstract", confidence=0.95, raw_segment="Abstract"),
        type=SectionType.ABSTRACT,
        content=ParsedField(value="Abstract body", confidence=0.80, raw_segment="Abstract body"),
        body=ParsedField(value=[LatexText(start_line=1, end_line=1, raw_text="Abstract body", content="Abstract body")], confidence=0.80, raw_segment="Abstract body"),
        order=1,
    )

    intro_section = Section(
        title=ParsedField(value="Introduction", confidence=0.95, raw_segment="Introduction"),
        type=SectionType.INTRODUCTION,
        content=ParsedField(value="Intro body", confidence=0.80, raw_segment="Intro body"),
        body=ParsedField(value=[LatexText(start_line=1, end_line=1, raw_text="Intro body", content="Intro body")], confidence=0.80, raw_segment="Intro body"),
        order=2,
    )

    paper = Paper(
        sections=ParsedField(
            value=[abstract_section, intro_section],
            confidence=0.90,
            raw_segment="sections",
        )
    )

    result = paper.get_section_by_type(SectionType.INTRODUCTION)

    assert result is not None
    assert result.title.value == "Introduction"


def test_get_section_by_type_returns_none_when_missing() -> None:
    paper = Paper(
        sections=ParsedField(value=[], confidence=1.0, raw_segment=None)
    )

    result = paper.get_section_by_type(SectionType.REFERENCES)

    assert result is None
    assert paper.has_section(SectionType.REFERENCES) is False


def test_venue_profile_exposes_word_count_policy_from_format_spec() -> None:
    venue = VenueProfile(
        id="venue-1",
        format_spec=FormatSpec(
            id="format-1",
            style_id="generic",
            max_words=8000,
            word_count_target=WordCountTarget.BODY_PLUS_ABSTRACT,
            include_references_in_word_count=False,
            include_appendices_in_word_count=False,
            include_footnotes_in_word_count=True,
        ),
        reference_spec=ReferenceSpec(id="ref-1"),
    )

    assert venue.max_words == 8000
    assert venue.word_count_target == WordCountTarget.BODY_PLUS_ABSTRACT
    assert venue.include_references_in_word_count is False
    assert venue.include_appendices_in_word_count is False
    assert venue.include_footnotes_in_word_count is True
