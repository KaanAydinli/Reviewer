from dataclasses import dataclass, field

from .authors import PaperAuthor
from .parsed_field import ParsedField


@dataclass(slots=True)
class PaperMetadata:
    title: ParsedField[str] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    authors: ParsedField[list[PaperAuthor]] = field(
        default_factory=lambda: ParsedField(value=[], confidence=0.0)
    )
    page_count: ParsedField[int] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    front_matter_word_count: ParsedField[int] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    front_matter_footnote_word_count: ParsedField[int] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    body_word_count: ParsedField[int] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    body_footnote_word_count: ParsedField[int] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    word_count: ParsedField[int] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    abstract_word_count: ParsedField[int] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    abstract_footnote_word_count: ParsedField[int] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    references_word_count: ParsedField[int] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    references_footnote_word_count: ParsedField[int] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    appendix_word_count: ParsedField[int] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    appendix_footnote_word_count: ParsedField[int] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    footnote_word_count: ParsedField[int] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    citation_style: ParsedField[str] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )

    @property
    def has_citation_style(self) -> bool:
        return self.citation_style.value is not None
