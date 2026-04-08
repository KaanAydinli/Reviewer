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
    word_count: ParsedField[int] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    abstract_word_count: ParsedField[int] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    appendix_word_count: ParsedField[int] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    citation_style: ParsedField[str] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
