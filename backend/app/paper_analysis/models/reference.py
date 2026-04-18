from dataclasses import dataclass, field

from .authors import ReferenceAuthor
from .enums import ReferenceSource, ReferenceType
from .parsed_field import ParsedField


@dataclass(slots=True)
class BibItem:
    """Raw parsed fields from a BibTeX entry (.bib file only).
    None on Reference means the reference came from \\bibitem — no structured fields."""
    entry_type: str = ""                                    # article, inproceedings, book, etc.
    citation_key: str = ""
    fields: dict[str, str] = field(default_factory=dict)   # raw key-value pairs as-is from .bib


@dataclass(slots=True)
class Reference:
    raw_text: str | None = None
    authors: ParsedField[list[ReferenceAuthor]] = field(
        default_factory=lambda: ParsedField(value=[], confidence=0.0)
    )
    title: ParsedField[str] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    year: ParsedField[int] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    venue: ParsedField[str] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    pages: ParsedField[str] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    doi: ParsedField[str] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    citation_key: str = ""
    type: ReferenceType = ReferenceType.UNKNOWN
    source: ReferenceSource = ReferenceSource.BIB_FILE
    bib_item: BibItem | None = None